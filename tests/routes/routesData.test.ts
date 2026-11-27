import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const dir = join(__dirname, "../../prisma/data");
const read = (f: string) => JSON.parse(readFileSync(join(dir, f), "utf8")).features;
const routes = read("routes.json") as Array<{
  geometry: { type: string; coordinates: [number, number][] };
  properties: { identifier: string; name: string; campus: string; color: string; placeIds: string[] };
}>;
const places = new Map<string, { geometry: { coordinates: [number, number] } }>(
  [...read("places.json")].map((p: any) => [p.properties.identifier, p]),
);

const meters = (a: [number, number], b: [number, number]) =>
  Math.hypot((a[0] - b[0]) * 92_800, (a[1] - b[1]) * 111_200);

describe("prisma/data/routes.json", () => {
  it("hay al menos dos rutas de ejemplo con ids únicos", () => {
    expect(routes.length).toBeGreaterThanOrEqual(2);
    expect(new Set(routes.map((r) => r.properties.identifier)).size).toBe(routes.length);
  });

  it.each(routes.map((r) => [r.properties.identifier, r] as const))("%s es válida", (_id, r) => {
    expect(r.geometry.type).toBe("LineString");
    expect(r.geometry.coordinates.length).toBeGreaterThan(5);
    expect(r.properties.color).toMatch(/^#[0-9a-f]{6}$/);
    expect(r.properties.placeIds.length).toBeGreaterThanOrEqual(3);
    for (const id of r.properties.placeIds) expect(places.has(id), id).toBe(true);
  });

  it("el trazado pasa junto a cada parada (a menos de 60 m)", () => {
    for (const r of routes) {
      for (const id of r.properties.placeIds) {
        const p = places.get(id)!.geometry.coordinates;
        const d = Math.min(...r.geometry.coordinates.map((c) => meters(c, p)));
        expect(d, `${r.properties.identifier} / ${id}`).toBeLessThan(60);
      }
    }
  });
});
