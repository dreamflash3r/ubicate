import {
  createProjection,
  distance,
  projectOnSegment,
  segmentIntersection,
  type LngLat,
  type Projection,
  type XY,
} from "./geo";

export interface GraphNode {
  id: number;
  xy: XY;
  lngLat: LngLat;
}

export interface GraphEdge {
  id: number;
  a: number;
  b: number;
  /** Metros. */
  length: number;
}

export interface Neighbor {
  to: number;
  length: number;
  /** Id de la arista original; -1 para los tramos que crea el snapping temporalmente. */
  edge: number;
}

export interface CampusGraph {
  projection: Projection;
  nodes: GraphNode[];
  edges: GraphEdge[];
  adjacency: Neighbor[][];
}

export interface BuildGraphOptions {
  /**
   * Metros. Dos vértices más cerca que esto son el mismo nodo, y un extremo a menos de esta distancia
   * del interior de otra línea se considera unido a ella. Absorbe la imprecisión de dibujar a mano.
   */
  toleranceM?: number;
  /**
   * Nivel de cada línea, en el mismo orden que `lines` (0 = suelo, 1 = puente, -1 = túnel…). Las líneas
   * de niveles distintos no se unen donde se cruzan: un puente solo toca el suelo por sus extremos.
   */
  levels?: number[];
}

export const DEFAULT_TOLERANCE_M = 2;

interface Split {
  t: number;
  node: number;
}

/**
 * Convierte un conjunto de líneas (los pasillos del campus) en un grafo navegable.
 *
 * Las líneas NO necesitan compartir vértices: los cruces y las uniones en T se detectan y se parten
 * automáticamente. Dibujar dos pasillos que se cruzan basta para que se puedan tomar uno desde el otro.
 */
export function buildCampusGraph(lines: LngLat[][], options: BuildGraphOptions = {}): CampusGraph {
  const tol = options.toleranceM ?? DEFAULT_TOLERANCE_M;

  const valid: LngLat[][] = [];
  const validLevels: number[] = [];
  lines.forEach((l, i) => {
    if (l.length < 2) return;
    valid.push(l);
    validLevels.push(options.levels?.[i] ?? 0);
  });
  const all = valid.flat();
  if (all.length === 0) {
    return { projection: createProjection(0, 0), nodes: [], edges: [], adjacency: [] };
  }

  const refLng = all.reduce((s, p) => s + p[0], 0) / all.length;
  const refLat = all.reduce((s, p) => s + p[1], 0) / all.length;
  const projection = createProjection(refLng, refLat);

  const nodes: GraphNode[] = [];
  const grid = new Map<string, number[]>();
  const cellOf = (v: number) => Math.floor(v / tol);

  function findOrCreateNode(xy: XY): number {
    const cx = cellOf(xy[0]);
    const cy = cellOf(xy[1]);
    let best = -1;
    let bestDist = tol;
    for (let ix = cx - 1; ix <= cx + 1; ix++) {
      for (let iy = cy - 1; iy <= cy + 1; iy++) {
        const bucket = grid.get(`${ix},${iy}`);
        if (!bucket) continue;
        for (const id of bucket) {
          const d = distance(nodes[id].xy, xy);
          if (d <= bestDist) {
            best = id;
            bestDist = d;
          }
        }
      }
    }
    if (best >= 0) return best;

    const id = nodes.length;
    nodes.push({ id, xy, lngLat: projection.toLngLat(xy) });
    const key = `${cx},${cy}`;
    const bucket = grid.get(key);
    if (bucket) bucket.push(id);
    else grid.set(key, [id]);
    return id;
  }

  // 1. Segmentos entre vértices consecutivos, ya con los vértices fusionados en nodos.
  const segs: Array<[number, number]> = [];
  const segLevel: number[] = [];
  const lineEnds = new Set<number>();
  const seen = new Set<string>();
  valid.forEach((line, lineIndex) => {
    const level = validLevels[lineIndex];
    let prev = findOrCreateNode(projection.toXY(line[0]));
    lineEnds.add(prev);
    for (let i = 1; i < line.length; i++) {
      const cur = findOrCreateNode(projection.toXY(line[i]));
      if (i === line.length - 1) lineEnds.add(cur);
      if (cur === prev) continue;
      const key = `${level}:${prev < cur ? `${prev}-${cur}` : `${cur}-${prev}`}`;
      if (!seen.has(key)) {
        seen.add(key);
        segs.push([prev, cur]);
        segLevel.push(level);
      }
      prev = cur;
    }
  });

  // 2. Cruces y uniones en T entre segmentos. Barrido por minX para no comparar todos con todos.
  const xyOf = (id: number) => nodes[id].xy;
  const bbox = segs.map(([a, b]) => {
    const pa = xyOf(a);
    const pb = xyOf(b);
    return {
      minX: Math.min(pa[0], pb[0]) - tol,
      maxX: Math.max(pa[0], pb[0]) + tol,
      minY: Math.min(pa[1], pb[1]) - tol,
      maxY: Math.max(pa[1], pb[1]) + tol,
    };
  });
  const order = segs.map((_, i) => i).sort((i, j) => bbox[i].minX - bbox[j].minX);
  const splits: Split[][] = segs.map(() => []);

  // Entre niveles distintos solo se une por un extremo de línea (donde un puente aterriza), nunca por un
  // vértice a mitad de tramo: ese pasa por encima o por debajo.
  const addTJunction = (host: number, node: number, otherLevel: number) => {
    const [a, b] = segs[host];
    if (node === a || node === b) return;
    if (otherLevel !== segLevel[host] && !lineEnds.has(node)) return;
    const pr = projectOnSegment(xyOf(node), xyOf(a), xyOf(b));
    if (pr.distance <= tol && pr.t > 0 && pr.t < 1) splits[host].push({ t: pr.t, node });
  };

  for (let oi = 0; oi < order.length; oi++) {
    const i = order[oi];
    for (let oj = oi + 1; oj < order.length; oj++) {
      const j = order[oj];
      if (bbox[j].minX > bbox[i].maxX) break;
      if (bbox[j].minY > bbox[i].maxY || bbox[j].maxY < bbox[i].minY) continue;

      const [a, b] = segs[i];
      const [c, d] = segs[j];

      const hit = segLevel[i] === segLevel[j] ? segmentIntersection(xyOf(a), xyOf(b), xyOf(c), xyOf(d)) : null;
      if (hit) {
        const node = findOrCreateNode(hit.point);
        splits[i].push({ t: hit.t, node });
        splits[j].push({ t: hit.u, node });
      }

      addTJunction(i, c, segLevel[j]);
      addTJunction(i, d, segLevel[j]);
      addTJunction(j, a, segLevel[i]);
      addTJunction(j, b, segLevel[i]);
    }
  }

  // 3. Aristas: cada segmento queda partido en los puntos donde toca a otro.
  const edges: GraphEdge[] = [];
  const edgeKeys = new Set<string>();
  const pushEdge = (u: number, v: number) => {
    if (u === v) return;
    const key = u < v ? `${u}-${v}` : `${v}-${u}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push({ id: edges.length, a: u, b: v, length: distance(xyOf(u), xyOf(v)) });
  };

  segs.forEach(([a, b], i) => {
    const chain: Split[] = [{ t: 0, node: a }, ...splits[i].sort((p, q) => p.t - q.t), { t: 1, node: b }];
    for (let k = 1; k < chain.length; k++) pushEdge(chain[k - 1].node, chain[k].node);
  });

  const adjacency: Neighbor[][] = nodes.map(() => []);
  for (const e of edges) {
    adjacency[e.a].push({ to: e.b, length: e.length, edge: e.id });
    adjacency[e.b].push({ to: e.a, length: e.length, edge: e.id });
  }

  return { projection, nodes, edges, adjacency };
}

/** Componente conexa de cada nodo y tamaño de cada componente. Sirve para detectar tramos aislados. */
export function connectedComponents(graph: CampusGraph): { componentOf: number[]; sizes: number[] } {
  const componentOf = new Array<number>(graph.nodes.length).fill(-1);
  const sizes: number[] = [];

  for (let start = 0; start < graph.nodes.length; start++) {
    if (componentOf[start] !== -1) continue;
    const id = sizes.length;
    let size = 0;
    const stack = [start];
    componentOf[start] = id;
    while (stack.length > 0) {
      const n = stack.pop()!;
      size++;
      for (const { to } of graph.adjacency[n]) {
        if (componentOf[to] === -1) {
          componentOf[to] = id;
          stack.push(to);
        }
      }
    }
    sizes.push(size);
  }

  return { componentOf, sizes };
}
