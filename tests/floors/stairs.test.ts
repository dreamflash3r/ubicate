import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { GROUND_FLOOR, levelsOf, stairNotice, stairRequirement } from "@/lib/floors/stairs";
import { FLOOR_ZONES, type FloorFeature, type FloorZone } from "@/lib/floors/zones";
import {
  buildCampusGraph,
  createProjection,
  extractWalkways,
  findCampusRoute,
  findCampusRouteVia,
  snapToNetwork,
  type LngLat,
  type RouteGeometry,
} from "@/lib/routing";

const zone: FloorZone = {
  id: "z",
  name: "Edificio",
  bounds: [-70.62, -33.51, -70.61, -33.5],
  minZoom: 18,
  stairs: [
    { id: "s1", name: "escalera norte", coordinates: [-70.615, -33.502] },
    { id: "s2", name: "escalera sur", coordinates: [-70.615, -33.508] },
  ],
};
const place = (lng: number, lat: number, floors?: number[] | null): FloorFeature => ({
  geometry: { type: "Point", coordinates: [lng, lat] },
  properties: { floors },
});
const inside = (floors?: number[] | null) => place(-70.615, -33.505, floors);
const outside = (floors?: number[] | null) => place(-70.6, -33.505, floors);

describe("stairRequirement", () => {
  it("exige escalera al subir de la calle a un piso alto del edificio", () => {
    const r = stairRequirement([zone], outside([1]), inside([2]));
    expect(r).toMatchObject({ fromFloor: 1, toFloor: 2 });
    expect(r?.zone).toBe(zone);
  });

  it("también al bajar", () => {
    expect(stairRequirement([zone], inside([3]), outside([1]))).toMatchObject({ fromFloor: 3, toFloor: 1 });
  });

  it("entre dos pisos altos distintos del mismo edificio", () => {
    expect(stairRequirement([zone], inside([2]), inside([4]))).toMatchObject({ fromFloor: 2, toFloor: 4 });
  });

  it("no exige nada si comparten piso", () => {
    expect(stairRequirement([zone], inside([1]), inside([1]))).toBeNull();
    expect(stairRequirement([zone], inside([1, 2]), inside([2]))).toBeNull();
    expect(stairRequirement([zone], outside([1]), inside([1]))).toBeNull();
  });

  it("no exige nada si ningún extremo está en un edificio con escaleras", () => {
    expect(stairRequirement([zone], outside([1]), outside([3]))).toBeNull();
  });

  it("ignora zonas sin escaleras", () => {
    const sinEscaleras: FloorZone = { ...zone, stairs: undefined };
    expect(stairRequirement([sinEscaleras], outside([1]), inside([2]))).toBeNull();
  });

  it("un lugar sin piso registrado se toma como piso de la calle", () => {
    expect(levelsOf(inside([]), zone)).toEqual([GROUND_FLOOR]);
    expect(levelsOf(inside(null), zone)).toEqual([GROUND_FLOOR]);
    expect(stairRequirement([zone], outside([1]), inside([]))).toBeNull();
  });

  it("con lugares de varios pisos toma el par que menos escalera obliga", () => {
    expect(stairRequirement([zone], outside([1]), inside([2, 5]))).toMatchObject({ fromFloor: 1, toFloor: 2 });
  });
});

describe("stairNotice", () => {
  it("dice subir o bajar y a qué piso", () => {
    const up = { zone, fromFloor: 1, toFloor: 2 };
    expect(stairNotice(up, { name: "escalera oriente" })).toBe(
      "Esta ruta pasa por la escalera oriente para subir al piso 2.",
    );
    expect(stairNotice({ zone, fromFloor: 3, toFloor: 1 }, { name: "escalera poniente" })).toBe(
      "Esta ruta pasa por la escalera poniente para bajar al piso 1.",
    );
  });
});

describe("findCampusRouteVia", () => {
  // Pasillo horizontal de 400 m. Origen en el oeste, destino en el este; escaleras en x=50 y x=350.
  const proj = createProjection(-70.6098, -33.4984);
  const at = (x: number, y: number): LngLat => proj.toLngLat([x, y]);
  const graph = buildCampusGraph([[at(0, 0), at(400, 0)]]);
  const pointAt = (x: number, y = 0): RouteGeometry => ({ type: "Point", coordinates: at(x, y) });
  const via = (id: string, x: number) => ({ id, name: id, coordinates: at(x, 0) });

  it("elige la escalera que hace más corto el viaje completo, no la más cercana al origen", () => {
    // Origen x=300, destino x=380: la escalera en x=350 queda de paso; la de x=50 obliga a ir y volver.
    const r = findCampusRouteVia(graph, pointAt(300), pointAt(380), [via("oeste", 50), via("este", 350)]);
    expect(r.ok && r.via?.id).toBe("este");
    expect(r.ok && Math.round(r.distanceM)).toBe(80);
  });

  it("prefiere la escalera que queda de paso aunque otra esté más cerca del origen", () => {
    // Pasillo de 400 m con dos ramales: uno de 300 m hacia el norte en x=100 (escalera "cerca", pegada al
    // origen pero con 300 m de ida y 300 de vuelta) y uno corto de 10 m en x=300 (escalera "lejos").
    const forked = buildCampusGraph([
      [at(0, 0), at(400, 0)],
      [at(100, 0), at(100, 300)],
      [at(300, 0), at(300, 10)],
    ]);
    const near = { id: "cerca", name: "cerca", coordinates: at(100, 300) };
    const far = { id: "lejos", name: "lejos", coordinates: at(300, 10) };
    const r = findCampusRouteVia(forked, pointAt(90), pointAt(390), [near, far]);
    expect(r.ok && r.via?.id).toBe("lejos");
  });

  it("la ruta devuelta pasa realmente por la escalera", () => {
    const r = findCampusRouteVia(graph, pointAt(10), pointAt(390), [via("centro", 200)]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const nearStair = r.coordinates.some((c) => {
      const [x, y] = proj.toXY(c);
      return Math.hypot(x - 200, y) < 0.5;
    });
    expect(nearStair).toBe(true);
    expect(r.toViaM).toBeCloseTo(190, 0);
    expect(r.distanceM).toBeCloseTo(380, 0);
  });

  it("cuando hay que volver sobre los pasos, la distancia incluye el desvío", () => {
    const direct = findCampusRoute(graph, pointAt(100), pointAt(150));
    const viaBehind = findCampusRouteVia(graph, pointAt(100), pointAt(150), [via("atras", 20)]);
    expect(direct.ok && viaBehind.ok && viaBehind.distanceM).toBeCloseTo(80 + 130, 0);
  });

  it("sin puntos obligados es la ruta normal", () => {
    const a = findCampusRouteVia(graph, pointAt(10), pointAt(300), []);
    const b = findCampusRoute(graph, pointAt(10), pointAt(300));
    expect(a.ok && a.via).toBeNull();
    expect(a.ok && b.ok && a.distanceM).toBe(b.ok && b.distanceM);
  });

  it("si ninguna escalera es alcanzable, informa el fallo en vez de dar una ruta sin escalera", () => {
    // Origen y destino en un pasillo; las dos escaleras en otro pasillo desconectado.
    const islands = buildCampusGraph([
      [at(0, 0), at(100, 0)],
      [at(0, 500), at(100, 500)],
    ]);
    const r = findCampusRouteVia(islands, pointAt(10), pointAt(90), [
      { id: "a", name: "a", coordinates: at(20, 500) },
      { id: "b", name: "b", coordinates: at(80, 500) },
    ]);
    expect(r.ok).toBe(false);
  });

  it("si solo una escalera es alcanzable, usa esa", () => {
    const islands = buildCampusGraph([
      [at(0, 0), at(100, 0)],
      [at(0, 500), at(100, 500)],
    ]);
    const r = findCampusRouteVia(islands, pointAt(10), pointAt(90), [
      { id: "aislada", name: "aislada", coordinates: at(50, 500) },
      { id: "buena", name: "buena", coordinates: at(50, 0) },
    ]);
    expect(r.ok && r.via?.id).toBe("buena");
  });
});

describe("escaleras configuradas de Ingeniería (datos reales)", () => {
  const root = resolve(__dirname, "../..");
  const walk = extractWalkways(JSON.parse(readFileSync(resolve(root, "data/walkways/SJ.json"), "utf8")));
  const graph = buildCampusGraph(walk.lines, { levels: walk.levels });
  const places = (JSON.parse(readFileSync(resolve(root, "data/places.json"), "utf8")).features as any[]).filter(
    (p) => ["SJ", "SanJoaquin"].includes(p.properties.campus) && p.geometry.type === "Point",
  );
  const named = (name: string) => places.find((p) => p.properties.name.trim() === name);
  const ing = FLOOR_ZONES.find((z) => z.id === "SJ-ING")!;

  it("las dos escaleras quedan sobre un pasillo del mapa (si no, la ruta haría un tramo recto fantasma)", () => {
    expect(ing.stairs).toHaveLength(2);
    for (const stair of ing.stairs!) {
      const snap = snapToNetwork(graph, graph.projection.toXY(stair.coordinates), 5);
      expect(snap, stair.id).not.toBeNull();
      expect(snap!.distance, stair.id).toBeLessThan(2);
    }
  });

  it("A1 (piso 1) → B21 (piso 2) pasa por una escalera; A1 → A2 (ambos piso 1) no", () => {
    const a1 = named("A1");
    const b21 = named("B21");
    const a2 = named("A2");
    expect(a1 && b21 && a2).toBeTruthy();

    const req = stairRequirement(FLOOR_ZONES, a1, b21);
    expect(req).toMatchObject({ fromFloor: 1, toFloor: 2 });
    expect(stairRequirement(FLOOR_ZONES, a1, a2)).toBeNull();

    const r = findCampusRouteVia(
      graph,
      a1.geometry,
      b21.geometry,
      req!.zone.stairs!.map((s) => ({ id: s.id, name: s.name, coordinates: s.coordinates })),
    );
    expect(r.ok).toBe(true);
    if (r.ok) expect(["SJ-ING-oriente", "SJ-ING-poniente"]).toContain(r.via?.id);
  });

  it("un laboratorio de piso 4 desde la calle también pasa por escalera", () => {
    const lab = places.find((p) => p.properties.name === "Laboratorio de física");
    const outsideSpot = named("Cajero");
    expect(lab && outsideSpot).toBeTruthy();
    expect(stairRequirement(FLOOR_ZONES, outsideSpot, lab)).toMatchObject({ toFloor: 4 });
  });
});
