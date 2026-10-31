import type { LngLat } from "./geo";
import { buildCampusGraph, type CampusGraph } from "./graph";

// Campus que ya tienen pasillos mapeados. Los demás no ofrecen "Cómo llegar" hasta tener su archivo.
export type WalkwayCampus = "SJ";

// El mismo campus aparece en places.json como "SJ" o "SanJoaquin" (ver el comentario de `siglas`).
const CAMPUS_ALIASES: Record<string, WalkwayCampus> = {
  SJ: "SJ",
  SanJoaquin: "SJ",
};

export function walkwayCampusOf(campus: string | undefined | null): WalkwayCampus | null {
  if (!campus) return null;
  return CAMPUS_ALIASES[campus] ?? null;
}

function isLngLat(value: unknown): value is LngLat {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    typeof value[0] === "number" &&
    typeof value[1] === "number" &&
    Number.isFinite(value[0]) &&
    Number.isFinite(value[1]) &&
    Math.abs(value[0]) <= 180 &&
    Math.abs(value[1]) <= 90
  );
}

function toLine(coords: unknown): LngLat[] | null {
  if (!Array.isArray(coords)) return null;
  const line = coords.filter(isLngLat).map(([lng, lat]) => [lng, lat] as LngLat);
  return line.length >= 2 ? line : null;
}

export interface WalkwayLines {
  lines: LngLat[][];
  /** Nivel de cada línea (propiedad `layer` del Feature; 0 si no trae). Ver BuildGraphOptions.levels. */
  levels: number[];
}

/**
 * Saca las líneas de un GeoJSON de pasillos. A diferencia de parseRouteGeoJSON (que une todo en UN
 * recorrido ordenado), acá cada LineString es un pasillo independiente.
 */
export function extractWalkways(geojson: unknown): WalkwayLines {
  const lines: LngLat[][] = [];
  const levels: number[] = [];

  const push = (coords: unknown, level: number) => {
    const line = toLine(coords);
    if (!line) return;
    lines.push(line);
    levels.push(level);
  };

  const visit = (node: unknown, level: number, depth = 0) => {
    if (depth > 6 || !node || typeof node !== "object") return;
    const obj = node as Record<string, unknown>;
    switch (obj.type) {
      case "FeatureCollection":
        if (Array.isArray(obj.features)) obj.features.forEach((f) => visit(f, level, depth + 1));
        return;
      case "Feature": {
        const layer = (obj.properties as Record<string, unknown> | null | undefined)?.layer;
        visit(obj.geometry, typeof layer === "number" && Number.isFinite(layer) ? layer : level, depth + 1);
        return;
      }
      case "GeometryCollection":
        if (Array.isArray(obj.geometries)) obj.geometries.forEach((g) => visit(g, level, depth + 1));
        return;
      case "LineString":
        push(obj.coordinates, level);
        return;
      case "MultiLineString":
        if (Array.isArray(obj.coordinates)) obj.coordinates.forEach((part) => push(part, level));
        return;
      default:
        return;
    }
  };

  visit(geojson, 0);
  return { lines, levels };
}

/** Solo las líneas, sin niveles. */
export function extractWalkwayLines(geojson: unknown): LngLat[][] {
  return extractWalkways(geojson).lines;
}

const graphCache = new Map<WalkwayCampus, Promise<CampusGraph>>();

// Import dinámico: el JSON viaja en su propio chunk y el service worker lo deja disponible offline.
async function loadWalkwayGeoJSON(campus: WalkwayCampus): Promise<unknown> {
  switch (campus) {
    case "SJ":
      return (await import("@/data/walkways/SJ.json")).default;
  }
}

export function getCampusGraph(campus: WalkwayCampus): Promise<CampusGraph> {
  let promise = graphCache.get(campus);
  if (!promise) {
    promise = loadWalkwayGeoJSON(campus).then((json) => {
      const { lines, levels } = extractWalkways(json);
      return buildCampusGraph(lines, { levels });
    });
    graphCache.set(campus, promise);
    // Si falla, no se cachea el error: el próximo intento vuelve a probar.
    promise.catch(() => graphCache.delete(campus));
  }
  return promise;
}
