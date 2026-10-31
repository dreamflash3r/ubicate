// Edificios con varios pisos superpuestos en el mapa. Dentro de una "zona" los lugares comparten casi las
// mismas coordenadas en distintos pisos (A1, B21, BC21…), así que al acercarse se pueden filtrar por piso.
//
// Este archivo es lógica pura (sin React ni maplibre) para poder probarla sin navegador.

/** [oeste, sur, este, norte] en grados. */
export type Bounds = [west: number, south: number, east: number, north: number];

/** Una escalera que une los pisos de una zona. */
export interface Stair {
  id: string;
  name: string;
  /** [lng, lat]. Debe quedar sobre un pasillo del mapa de pasillos para que las rutas la crucen. */
  coordinates: [number, number];
}

export interface FloorZone {
  id: string;
  /** Nombre que ve la persona en el selector. */
  name: string;
  bounds: Bounds;
  /** Zoom mínimo para que aparezca el selector. */
  minZoom: number;
  /**
   * Escaleras del edificio. Si hay, una ruta entre pisos distintos tiene que pasar por una de ellas
   * (ver lib/floors/stairs.ts). Se asume que todas sirven a todos los pisos de la zona.
   */
  stairs?: Stair[];
}

/**
 * Para agregar otro edificio: súmale una zona con su rectángulo. Los pisos que se ofrecen salen de los
 * lugares que caen dentro, no hay que declararlos acá.
 */
export const FLOOR_ZONES: FloorZone[] = [
  {
    id: "SJ-ING",
    name: "Ingeniería",
    // Rectángulo que abarca las salas A*, B* y BC* de Ingeniería (San Joaquín) más ~30 m de margen,
    // e incluye los laboratorios y oficinas de los pisos superiores del mismo complejo.
    bounds: [-70.6135, -33.50086, -70.61212, -33.49951],
    minZoom: 18,
    // Posiciones tomadas de una captura del mapa georreferenciada con 12 lugares conocidos (error < 0,2 m).
    stairs: [
      { id: "SJ-ING-oriente", name: "escalera oriente", coordinates: [-70.612592, -33.500285] },
      { id: "SJ-ING-poniente", name: "escalera poniente", coordinates: [-70.613031, -33.500401] },
    ],
  },
];

/** Lo mínimo que necesita este módulo de un lugar; el `Feature` de la app lo cumple. */
export interface FloorFeature {
  geometry: { type: string; coordinates: unknown };
  properties: { floors?: number[] | null };
}

function inBounds([west, south, east, north]: Bounds, lng: number, lat: number): boolean {
  return lng >= west && lng <= east && lat >= south && lat <= north;
}

/** La zona está en pantalla y hay suficiente zoom como para mostrar su selector. */
export function findActiveZone(zones: FloorZone[], zoom: number, view: Bounds): FloorZone | null {
  const [vw, vs, ve, vn] = view;
  return (
    zones.find((z) => {
      if (zoom < z.minZoom) return false;
      const [w, s, e, n] = z.bounds;
      return w <= ve && e >= vw && s <= vn && n >= vs;
    }) ?? null
  );
}

/** Solo los puntos se filtran por piso; las áreas (polígonos) se dejan siempre. */
export function isInZone(feature: FloorFeature, zone: FloorZone): boolean {
  if (feature.geometry.type !== "Point") return false;
  const coords = feature.geometry.coordinates;
  if (!Array.isArray(coords) || typeof coords[0] !== "number" || typeof coords[1] !== "number") return false;
  return inBounds(zone.bounds, coords[0], coords[1]);
}

function floorsOf(feature: FloorFeature): number[] {
  return (feature.properties.floors ?? []).filter((f) => Number.isInteger(f));
}

/**
 * Pisos del edificio: del más bajo al más alto de los lugares de la zona, sin saltarse ninguno, como los
 * botones de un ascensor. Un piso sin lugares igual aparece (con cantidad 0).
 */
export function zoneFloors(zone: FloorZone, features: FloorFeature[]): number[] {
  let min = Infinity;
  let max = -Infinity;
  for (const f of features) {
    if (!isInZone(f, zone)) continue;
    for (const floor of floorsOf(f)) {
      if (floor < min) min = floor;
      if (floor > max) max = floor;
    }
  }
  if (min === Infinity) return [];
  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
}

/** Cuántos lugares hay en cada piso. Un lugar de varios pisos cuenta en cada uno. */
export function floorCounts(zone: FloorZone, features: FloorFeature[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const f of features) {
    if (!isInZone(f, zone)) continue;
    for (const floor of new Set(floorsOf(f))) counts.set(floor, (counts.get(floor) ?? 0) + 1);
  }
  return counts;
}

/**
 * Un lugar fuera de la zona se ve siempre. Dentro de la zona se ve si es de ese piso; si no tiene piso
 * registrado se deja visible, para no esconder en silencio algo que no sabemos dónde está.
 */
export function isVisibleOnFloor(feature: FloorFeature, zone: FloorZone, floor: number): boolean {
  if (!isInZone(feature, zone)) return true;
  const floors = floorsOf(feature);
  return floors.length === 0 || floors.includes(floor);
}

export function filterByFloor<T extends FloorFeature>(
  features: T[],
  zone: FloorZone | null,
  floor: number | null,
): T[] {
  if (!zone || floor === null) return features;
  return features.filter((f) => isVisibleOnFloor(f, zone, floor));
}

/** "1", "2"… y "S1" para subterráneos (piso -1). */
export function formatFloor(floor: number): string {
  return floor < 0 ? `S${-floor}` : String(floor);
}
