import { distance, projectOnSegment, sampleRing, type LngLat, type XY } from "./geo";
import type { CampusGraph, Neighbor } from "./graph";
import { aStar } from "./pathfinding";

export type RouteGeometry =
  { type: "Point"; coordinates: [number, number] } | { type: "Polygon"; coordinates: [number, number][][] };

/** Misma velocidad que usa la notificación de ruta (5 km/h). */
export const WALKING_SPEED_M_PER_MIN = 83.33;
/** Un lugar a más de esto de cualquier pasillo dibujado se considera fuera de la red. */
export const DEFAULT_MAX_SNAP_M = 80;
const RING_SAMPLE_STEP_M = 4;

export type RouteFailure =
  "NO_NETWORK" | "ORIGIN_OFF_NETWORK" | "DESTINATION_OFF_NETWORK" | "NO_PATH" | "UNSUPPORTED_GEOMETRY";

export type CampusRouteResult =
  | {
      ok: true;
      coordinates: LngLat[];
      distanceM: number;
      durationMin: number;
      /** Metros de "campo traviesa" entre el lugar y el pasillo más cercano, en cada extremo. */
      originSnapM: number;
      destinationSnapM: number;
    }
  | { ok: false; reason: RouteFailure; message: string };

export interface Snap {
  edge: number;
  /** Posición a lo largo de la arista, 0 = extremo a, 1 = extremo b. */
  t: number;
  /** Punto sobre el pasillo. */
  xy: XY;
  /** Distancia del ancla al pasillo. */
  distance: number;
  /** Punto del lugar desde el que se sale/llega (el propio punto, o el borde de un polígono). */
  anchor: XY;
}

function fail(reason: RouteFailure, message: string): CampusRouteResult {
  return { ok: false, reason, message };
}

/** Punto más cercano de la red a `anchor`, o null si ninguno queda a menos de `maxDistanceM`. */
export function snapToNetwork(graph: CampusGraph, anchor: XY, maxDistanceM = DEFAULT_MAX_SNAP_M): Snap | null {
  let best: Snap | null = null;
  for (const edge of graph.edges) {
    const pr = projectOnSegment(anchor, graph.nodes[edge.a].xy, graph.nodes[edge.b].xy);
    if (pr.distance <= maxDistanceM && (!best || pr.distance < best.distance)) {
      best = { edge: edge.id, t: pr.t, xy: pr.point, distance: pr.distance, anchor };
    }
  }
  return best;
}

// Un punto sale/llega desde sí mismo. Un polígono (edificio) sale/llega por el borde que quede más
// cerca de un pasillo: es lo más parecido a "la puerta" que se puede inferir sin dibujarlas.
function anchorsOf(geometry: RouteGeometry, graph: CampusGraph): XY[] | null {
  if (geometry.type === "Point") return [graph.projection.toXY(geometry.coordinates)];
  if (geometry.type === "Polygon" && geometry.coordinates[0]?.length >= 4) {
    return sampleRing(
      geometry.coordinates[0].map((p) => graph.projection.toXY(p)),
      RING_SAMPLE_STEP_M,
    );
  }
  return null;
}

function snapGeometry(graph: CampusGraph, geometry: RouteGeometry, maxSnapM: number): Snap | null | "unsupported" {
  const anchors = anchorsOf(geometry, graph);
  if (!anchors) return "unsupported";
  let best: Snap | null = null;
  for (const anchor of anchors) {
    const snap = snapToNetwork(graph, anchor, maxSnapM);
    if (snap && (!best || snap.distance < best.distance)) best = snap;
  }
  return best;
}

interface Overlay {
  count: number;
  xyOf: (node: number) => XY;
  neighbors: (node: number) => Neighbor[];
}

// Inserta los puntos de snapping como nodos virtuales partiendo temporalmente sus aristas, sin tocar el
// grafo compartido. Los nodos virtuales llevan los ids base, base+1, ...
function overlayWithSnaps(graph: CampusGraph, snaps: Snap[]): Overlay {
  const base = graph.nodes.length;
  const patched = new Map<number, Neighbor[]>();
  const virtualAdjacency: Neighbor[][] = snaps.map(() => []);
  const xyOf = (n: number): XY => (n < base ? graph.nodes[n].xy : snaps[n - base].xy);

  const currentNeighbors = (n: number): Neighbor[] => {
    if (n >= base) return virtualAdjacency[n - base];
    let list = patched.get(n);
    if (!list) {
      list = [...graph.adjacency[n]];
      patched.set(n, list);
    }
    return list;
  };

  const link = (u: number, v: number) => {
    const length = distance(xyOf(u), xyOf(v));
    currentNeighbors(u).push({ to: v, length, edge: -1 });
    currentNeighbors(v).push({ to: u, length, edge: -1 });
  };

  const virtualsByEdge = new Map<number, number[]>();
  snaps.forEach((s, i) => {
    const list = virtualsByEdge.get(s.edge);
    if (list) list.push(i);
    else virtualsByEdge.set(s.edge, [i]);
  });

  for (const [edgeId, indices] of virtualsByEdge) {
    const edge = graph.edges[edgeId];
    for (const end of [edge.a, edge.b]) {
      patched.set(
        end,
        currentNeighbors(end).filter((nb) => nb.edge !== edgeId),
      );
    }
    indices.sort((p, q) => snaps[p].t - snaps[q].t);
    const chain = [edge.a, ...indices.map((i) => base + i), edge.b];
    for (let k = 1; k < chain.length; k++) link(chain[k - 1], chain[k]);
  }

  return {
    count: base + snaps.length,
    xyOf,
    neighbors: (n) => (n >= base ? virtualAdjacency[n - base] : (patched.get(n) ?? graph.adjacency[n])),
  };
}

export interface FindRouteOptions {
  maxSnapM?: number;
}

/** Ruta caminable entre dos lugares del campus, usando solo los pasillos del grafo. */
export function findCampusRoute(
  graph: CampusGraph,
  from: RouteGeometry,
  to: RouteGeometry,
  options: FindRouteOptions = {},
): CampusRouteResult {
  if (graph.edges.length === 0) {
    return fail("NO_NETWORK", "Todavía no hay pasillos mapeados para este campus.");
  }
  const maxSnapM = options.maxSnapM ?? DEFAULT_MAX_SNAP_M;

  const origin = snapGeometry(graph, from, maxSnapM);
  if (origin === "unsupported") return fail("UNSUPPORTED_GEOMETRY", "No podemos calcular la ruta desde este lugar.");
  if (!origin) return fail("ORIGIN_OFF_NETWORK", "El punto de partida está muy lejos de los pasillos mapeados.");

  const destination = snapGeometry(graph, to, maxSnapM);
  if (destination === "unsupported")
    return fail("UNSUPPORTED_GEOMETRY", "No podemos calcular la ruta hacia este lugar.");
  if (!destination) return fail("DESTINATION_OFF_NETWORK", "El destino está muy lejos de los pasillos mapeados.");

  const overlay = overlayWithSnaps(graph, [origin, destination]);
  const startId = graph.nodes.length;
  const goalId = startId + 1;
  const goalXY = destination.xy;

  const found = aStar(
    overlay.count,
    (n) => overlay.neighbors(n),
    startId,
    goalId,
    (n) => distance(overlay.xyOf(n), goalXY),
  );
  if (!found) {
    return fail("NO_PATH", "No encontramos un camino entre estos dos lugares: los pasillos mapeados no los conectan.");
  }

  // Conectores en línea recta lugar→pasillo en cada punta; entre medio, solo pasillos.
  const points: XY[] = [origin.anchor, ...found.path.map((n) => overlay.xyOf(n)), destination.anchor];
  const deduped = points.filter((p, i) => i === 0 || distance(p, points[i - 1]) > 0.05);

  let distanceM = 0;
  for (let i = 1; i < deduped.length; i++) distanceM += distance(deduped[i - 1], deduped[i]);

  return {
    ok: true,
    coordinates: deduped.map((p) => graph.projection.toLngLat(p)),
    distanceM,
    durationMin: Math.max(1, Math.ceil(distanceM / WALKING_SPEED_M_PER_MIN)),
    originSnapM: origin.distance,
    destinationSnapM: destination.distance,
  };
}
