import { describe, expect, it } from "vitest";

import {
  filterByFloor,
  findActiveZone,
  floorCounts,
  formatFloor,
  isInZone,
  isVisibleOnFloor,
  zoneFloors,
  type FloorFeature,
  type FloorZone,
} from "@/lib/floors/zones";

const zone: FloorZone = { id: "z", name: "Edificio", bounds: [-70.62, -33.51, -70.61, -33.5], minZoom: 18 };

const point = (lng: number, lat: number, floors?: number[] | null): FloorFeature => ({
  geometry: { type: "Point", coordinates: [lng, lat] },
  properties: { floors },
});
const inside = (floors?: number[] | null) => point(-70.615, -33.505, floors);
const outside = (floors?: number[] | null) => point(-70.6, -33.505, floors);

describe("isInZone", () => {
  it("acepta puntos dentro del rectángulo y rechaza los de afuera", () => {
    expect(isInZone(inside([1]), zone)).toBe(true);
    expect(isInZone(outside([1]), zone)).toBe(false);
  });

  it("incluye el borde", () => {
    expect(isInZone(point(-70.62, -33.51), zone)).toBe(true);
  });

  it("ignora polígonos y geometrías raras", () => {
    const polygon: FloorFeature = { geometry: { type: "Polygon", coordinates: [[]] }, properties: { floors: [1] } };
    expect(isInZone(polygon, zone)).toBe(false);
    expect(isInZone({ geometry: { type: "Point", coordinates: "x" }, properties: {} }, zone)).toBe(false);
  });
});

describe("zoneFloors", () => {
  it("va del piso más bajo al más alto sin saltarse ninguno", () => {
    expect(zoneFloors(zone, [inside([1]), inside([2]), inside([4])])).toEqual([1, 2, 3, 4]);
  });

  it("solo mira los lugares de la zona", () => {
    expect(zoneFloors(zone, [inside([1]), outside([7])])).toEqual([1]);
  });

  it("incluye subterráneos y lugares de varios pisos", () => {
    expect(zoneFloors(zone, [inside([-1]), inside([1, 3])])).toEqual([-1, 0, 1, 2, 3]);
  });

  it("devuelve vacío si no hay pisos registrados", () => {
    expect(zoneFloors(zone, [inside([]), inside(null), inside(undefined), outside([2])])).toEqual([]);
  });
});

describe("floorCounts", () => {
  it("cuenta un lugar de varios pisos en cada uno", () => {
    const counts = floorCounts(zone, [inside([1]), inside([1, 2]), inside([2]), outside([2])]);
    expect(counts.get(1)).toBe(2);
    expect(counts.get(2)).toBe(2);
    expect(counts.get(3)).toBeUndefined();
  });
});

describe("isVisibleOnFloor / filterByFloor", () => {
  const a1 = inside([1]);
  const b21 = inside([2]);
  const both = inside([1, 2]);
  const noFloor = inside([]);
  const other = outside([1]);
  const all = [a1, b21, both, noFloor, other];

  it("dentro de la zona solo se ve el piso elegido", () => {
    expect(filterByFloor(all, zone, 2)).toEqual([b21, both, noFloor, other]);
    expect(filterByFloor(all, zone, 1)).toEqual([a1, both, noFloor, other]);
  });

  it("un piso sin lugares deja solo lo que no se puede ubicar o está afuera", () => {
    expect(filterByFloor(all, zone, 3)).toEqual([noFloor, other]);
  });

  it("lo de afuera de la zona nunca se esconde", () => {
    expect(isVisibleOnFloor(outside([7]), zone, 2)).toBe(true);
  });

  it("sin zona o sin piso elegido no se filtra nada", () => {
    expect(filterByFloor(all, null, 2)).toBe(all);
    expect(filterByFloor(all, zone, null)).toBe(all);
  });
});

describe("findActiveZone", () => {
  const view = (w: number, s: number, e: number, n: number): [number, number, number, number] => [w, s, e, n];

  it("activa la zona cuando está en pantalla y hay zoom suficiente", () => {
    expect(findActiveZone([zone], 19, view(-70.616, -33.506, -70.614, -33.504))).toBe(zone);
  });

  it("no la activa con poco zoom", () => {
    expect(findActiveZone([zone], 17.5, view(-70.616, -33.506, -70.614, -33.504))).toBeNull();
  });

  it("no la activa si la zona queda fuera de pantalla", () => {
    expect(findActiveZone([zone], 19, view(-70.59, -33.506, -70.58, -33.504))).toBeNull();
  });

  it("la activa si solo asoma una esquina de la zona", () => {
    expect(findActiveZone([zone], 19, view(-70.612, -33.502, -70.59, -33.49))).toBe(zone);
  });
});

describe("formatFloor", () => {
  it("muestra los subterráneos como S1, S2…", () => {
    expect(formatFloor(2)).toBe("2");
    expect(formatFloor(-1)).toBe("S1");
  });
});
