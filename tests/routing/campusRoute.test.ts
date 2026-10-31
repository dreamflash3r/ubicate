import { describe, expect, it } from "vitest";

import {
  buildCampusGraph,
  connectedComponents,
  createProjection,
  extractWalkwayLines,
  extractWalkways,
  findCampusRoute,
  type LngLat,
  type RouteGeometry,
} from "@/lib/routing";

// Origen arbitrario cerca de San Joaquín; todo se escribe en metros desde ahí para que los casos se lean.
const proj = createProjection(-70.6098, -33.4984);
const at = (x: number, y: number): LngLat => proj.toLngLat([x, y]);
const line = (...pts: Array<[number, number]>): LngLat[] => pts.map(([x, y]) => at(x, y));
const pointAt = (x: number, y: number): RouteGeometry => ({ type: "Point", coordinates: at(x, y) });

describe("buildCampusGraph", () => {
  it("parte dos líneas que se cruzan sin compartir vértices", () => {
    const graph = buildCampusGraph([line([-100, 0], [100, 0]), line([0, -100], [0, 100])]);
    expect(graph.nodes).toHaveLength(5); // 4 extremos + el cruce
    expect(graph.edges).toHaveLength(4);
    expect(connectedComponents(graph).sizes).toEqual([5]);
  });

  it("une un extremo que queda a pocos metros de otra línea (unión en T)", () => {
    const graph = buildCampusGraph([line([-100, 0], [100, 0]), line([0, -50], [0, 0.8])]);
    expect(connectedComponents(graph).sizes).toHaveLength(1);
  });

  it("deja separadas las líneas que no se tocan", () => {
    const graph = buildCampusGraph([line([0, 0], [50, 0]), line([0, 30], [50, 30])]);
    expect(connectedComponents(graph).sizes).toHaveLength(2);
  });

  it("ignora líneas degeneradas", () => {
    const graph = buildCampusGraph([line([0, 0]), line([5, 5], [5, 5])]);
    expect(graph.edges).toHaveLength(0);
  });
});

describe("niveles (puentes y túneles)", () => {
  it("un puente que pasa por encima de un pasillo no se une a él en el cruce", () => {
    const ground = line([-100, 0], [100, 0]);
    const bridge = line([0, -100], [0, 100]);
    const flat = buildCampusGraph([ground, bridge]);
    const layered = buildCampusGraph([ground, bridge], { levels: [0, 1] });
    expect(connectedComponents(flat).sizes).toHaveLength(1);
    expect(connectedComponents(layered).sizes).toHaveLength(2);
  });

  it("un puente sí se une al suelo por sus extremos", () => {
    // Tramo de suelo, puente en el medio, tramo de suelo: un solo pasillo partido por el tipo de vía.
    const graph = buildCampusGraph([line([0, 0], [50, 0]), line([50, 0], [80, 0]), line([80, 0], [130, 0])], {
      levels: [0, 1, 0],
    });
    expect(connectedComponents(graph).sizes).toHaveLength(1);
    const r = findCampusRoute(graph, pointAt(0, 0), pointAt(130, 0));
    expect(r.ok && Math.round(r.distanceM)).toBe(130);
  });

  it("aterriza en una unión en T contra el suelo cuando el extremo del puente queda sobre un pasillo", () => {
    const graph = buildCampusGraph([line([-100, 0], [100, 0]), line([0, 0.8], [0, 60])], { levels: [0, 1] });
    expect(connectedComponents(graph).sizes).toHaveLength(1);
  });
});

describe("findCampusRoute", () => {
  const cross = buildCampusGraph([line([-100, 0], [100, 0]), line([0, -100], [0, 100])]);

  it("cruza de un pasillo a otro por la intersección", () => {
    const r = findCampusRoute(cross, pointAt(-90, 0), pointAt(0, 90));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.distanceM).toBeCloseTo(180, 0);
    expect(r.originSnapM).toBeLessThan(0.01);
    expect(r.durationMin).toBe(3);
  });

  it("suma los tramos a campo traviesa entre el lugar y el pasillo", () => {
    const r = findCampusRoute(cross, pointAt(-90, 10), pointAt(0, 90));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.originSnapM).toBeCloseTo(10, 1);
    expect(r.distanceM).toBeCloseTo(10 + 90 + 90, 0);
    // La ruta arranca exactamente en el lugar, no en el pasillo.
    const [x, y] = proj.toXY(r.coordinates[0]);
    expect(x).toBeCloseTo(-90, 3);
    expect(y).toBeCloseTo(10, 3);
  });

  it("elige el camino más corto entre dos alternativas", () => {
    // Cuadrado de 100 m con una diagonal que solo conecta dos esquinas.
    const graph = buildCampusGraph([line([0, 0], [100, 0], [100, 100], [0, 100], [0, 0]), line([0, 0], [100, 100])]);
    const r = findCampusRoute(graph, pointAt(0, 0), pointAt(100, 100));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.distanceM).toBeCloseTo(Math.hypot(100, 100), 0);
  });

  it("maneja origen y destino sobre la misma arista", () => {
    const graph = buildCampusGraph([line([0, 0], [200, 0])]);
    const r = findCampusRoute(graph, pointAt(40, 0), pointAt(160, 0));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.distanceM).toBeCloseTo(120, 0);
  });

  it("no ensucia el grafo compartido entre consultas", () => {
    const edgesBefore = cross.edges.length;
    const adjBefore = JSON.stringify(cross.adjacency);
    findCampusRoute(cross, pointAt(-50, 5), pointAt(5, 60));
    findCampusRoute(cross, pointAt(-50, 5), pointAt(5, 60));
    expect(cross.edges.length).toBe(edgesBefore);
    expect(JSON.stringify(cross.adjacency)).toBe(adjBefore);
  });

  it("llega al borde de un polígono, no a su centro", () => {
    const building: RouteGeometry = {
      type: "Polygon",
      coordinates: [[at(20, 10), at(60, 10), at(60, 40), at(20, 40), at(20, 10)]],
    };
    const r = findCampusRoute(cross, pointAt(-90, 0), building);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // El lado sur del edificio queda a 10 m del pasillo horizontal.
    expect(r.destinationSnapM).toBeCloseTo(10, 0);
    const last = proj.toXY(r.coordinates[r.coordinates.length - 1]);
    expect(last[1]).toBeCloseTo(10, 0);
  });

  it("informa NO_NETWORK cuando el campus no tiene pasillos", () => {
    const r = findCampusRoute(buildCampusGraph([]), pointAt(0, 0), pointAt(10, 10));
    expect(r).toMatchObject({ ok: false, reason: "NO_NETWORK" });
  });

  it("informa que un lugar está fuera de la red", () => {
    const r = findCampusRoute(cross, pointAt(900, 900), pointAt(0, 50));
    expect(r).toMatchObject({ ok: false, reason: "ORIGIN_OFF_NETWORK" });
    const r2 = findCampusRoute(cross, pointAt(0, 50), pointAt(900, 900));
    expect(r2).toMatchObject({ ok: false, reason: "DESTINATION_OFF_NETWORK" });
  });

  it("informa NO_PATH cuando los pasillos no conectan", () => {
    const graph = buildCampusGraph([line([0, 0], [50, 0]), line([0, 30], [50, 30])]);
    const r = findCampusRoute(graph, pointAt(10, 0), pointAt(10, 30));
    expect(r).toMatchObject({ ok: false, reason: "NO_PATH" });
  });
});

describe("extractWalkwayLines", () => {
  it("toma LineString y MultiLineString y descarta polígonos y puntos", () => {
    const lines = extractWalkwayLines({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: {},
          geometry: {
            type: "LineString",
            coordinates: [
              [0, 0],
              [1, 1],
            ],
          },
        },
        {
          type: "Feature",
          properties: {},
          geometry: {
            type: "MultiLineString",
            coordinates: [
              [
                [2, 2],
                [3, 3],
              ],
              [
                [4, 4],
                [5, 5],
              ],
            ],
          },
        },
        {
          type: "Feature",
          properties: {},
          geometry: {
            type: "Polygon",
            coordinates: [
              [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 0],
              ],
            ],
          },
        },
        { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [9, 9] } },
      ],
    });
    expect(lines).toHaveLength(3);
  });

  it("lee el nivel (`layer`) de cada pasillo", () => {
    const w = extractWalkways({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: {},
          geometry: {
            type: "LineString",
            coordinates: [
              [0, 0],
              [1, 1],
            ],
          },
        },
        {
          type: "Feature",
          properties: { layer: 1 },
          geometry: {
            type: "LineString",
            coordinates: [
              [2, 2],
              [3, 3],
            ],
          },
        },
        {
          type: "Feature",
          properties: { layer: -1 },
          geometry: {
            type: "LineString",
            coordinates: [
              [4, 4],
              [5, 5],
            ],
          },
        },
      ],
    });
    expect(w.levels).toEqual([0, 1, -1]);
  });

  it("no revienta con basura", () => {
    expect(extractWalkwayLines(null)).toEqual([]);
    expect(extractWalkwayLines({ type: "FeatureCollection" })).toEqual([]);
    expect(
      extractWalkwayLines({
        type: "LineString",
        coordinates: [
          [0, 0],
          ["x", 1],
        ],
      }),
    ).toEqual([]);
  });
});
