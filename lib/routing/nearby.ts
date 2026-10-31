import { createProjection, projectOnSegment, type LngLat, type XY } from "./geo";

/** Categorías que vale la pena mencionar "en el camino": baños, comida y servicios. */
export const ROUTE_AMENITY_CATEGORIES: readonly string[] = [
  "bath",
  "food_lunch",
  "water",
  "photocopy",
  "computers",
  "shop",
  "financial",
  "dea",
];

/** Distancia máxima (m) entre un lugar y la ruta para considerarlo "en el camino". */
export const ROUTE_AMENITY_MAX_OFF_ROUTE_M = 25;

export interface NearbyOnRoute<T> {
  item: T;
  /** Distancia en metros desde el lugar hasta el punto más cercano de la ruta. */
  offRouteM: number;
  /** Metros recorridos desde el inicio de la ruta hasta ese punto más cercano (para ordenar "en el camino"). */
  alongM: number;
}

/**
 * Lugares que quedan a `maxOffRouteM` metros o menos de la ruta, ordenados en el orden en que se
 * pasa por ellos. Un lugar aparece una sola vez (en su punto más cercano de la ruta).
 */
export function placesAlongRoute<T>(
  route: LngLat[],
  candidates: T[],
  getCoordinates: (item: T) => LngLat,
  maxOffRouteM: number,
): NearbyOnRoute<T>[] {
  if (route.length < 2) return [];
  const proj = createProjection(route[0][0], route[0][1]);
  const pts: XY[] = route.map(proj.toXY);

  const cumulative: number[] = [0];
  for (let i = 1; i < pts.length; i++) {
    cumulative.push(cumulative[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }

  const found: NearbyOnRoute<T>[] = [];
  for (const item of candidates) {
    const p = proj.toXY(getCoordinates(item));
    let best = Infinity;
    let bestAlong = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const s = projectOnSegment(p, pts[i], pts[i + 1]);
      if (s.distance < best) {
        best = s.distance;
        bestAlong = cumulative[i] + s.t * (cumulative[i + 1] - cumulative[i]);
      }
    }
    if (best <= maxOffRouteM) found.push({ item, offRouteM: best, alongM: bestAlong });
  }
  return found.sort((a, b) => a.alongM - b.alongM);
}

/** Categoría con la que se agrupa un lugar "en el camino" (la primera que sea de servicio). */
export function amenityCategoryOf(categories: readonly string[]): string | null {
  return categories.find((c) => ROUTE_AMENITY_CATEGORIES.includes(c)) ?? null;
}
