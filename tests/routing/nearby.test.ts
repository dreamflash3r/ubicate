import { describe, expect, it } from "vitest";

import { createProjection, placesAlongRoute, type LngLat } from "@/lib/routing";

const proj = createProjection(-70.613, -33.5);
const at = (x: number, y: number): LngLat => proj.toLngLat([x, y]);
// Ruta de 100 m hacia el este y luego 100 m hacia el norte.
const route: LngLat[] = [at(0, 0), at(100, 0), at(100, 100)];
const coords = (p: { c: LngLat }) => p.c;

describe("placesAlongRoute", () => {
  it("incluye lugares cercanos, excluye lejanos y ordena por recorrido", () => {
    const places = [
      { id: "tarde", c: at(105, 80) }, // a 5 m, en el tramo norte
      { id: "lejos", c: at(50, 60) }, // a 60 m
      { id: "temprano", c: at(20, 10) }, // a 10 m, en el tramo este
    ];
    const r = placesAlongRoute(route, places, coords, 25);
    expect(r.map((x) => x.item.id)).toEqual(["temprano", "tarde"]);
    expect(r[0].offRouteM).toBeCloseTo(10, 0);
    expect(r[1].alongM).toBeCloseTo(180, 0);
  });

  it("devuelve vacío con rutas degeneradas", () => {
    expect(placesAlongRoute([at(0, 0)], [{ id: "a", c: at(0, 0) }], coords, 25)).toEqual([]);
  });
});
