import {
  WALKING_SPEED_M_PER_MIN,
  findCampusRoute,
  type CampusRouteResult,
  type FindRouteOptions,
  type RouteGeometry,
} from "./campusRoute";
import type { LngLat } from "./geo";
import type { CampusGraph } from "./graph";

/** Punto obligado del recorrido (p. ej. una escalera). */
export interface ViaPoint {
  id: string;
  name: string;
  coordinates: LngLat;
}

export type ViaRouteResult =
  | (Extract<CampusRouteResult, { ok: true }> & {
      /** Punto obligado por el que pasa la ruta; `null` si no se pidió ninguno. */
      via: ViaPoint | null;
      /** Metros caminados desde el origen hasta el punto obligado (0 si no hay). */
      toViaM: number;
    })
  | Extract<CampusRouteResult, { ok: false }>;

/**
 * Ruta que obligatoriamente pasa por UNO de los puntos `vias`, el que haga más corto el viaje completo
 * (origen → punto → destino). No es el punto más cercano al origen: una escalera cerca de la puerta pero
 * del lado equivocado del edificio puede costar más que otra un poco más lejos.
 */
export function findCampusRouteVia(
  graph: CampusGraph,
  from: RouteGeometry,
  to: RouteGeometry,
  vias: ViaPoint[],
  options: FindRouteOptions = {},
): ViaRouteResult {
  if (vias.length === 0) {
    const direct = findCampusRoute(graph, from, to, options);
    return direct.ok ? { ...direct, via: null, toViaM: 0 } : direct;
  }

  let best: Extract<ViaRouteResult, { ok: true }> | null = null;
  let firstFailure: Extract<CampusRouteResult, { ok: false }> | null = null;

  for (const via of vias) {
    const point: RouteGeometry = { type: "Point", coordinates: via.coordinates };
    const first = findCampusRoute(graph, from, point, options);
    if (!first.ok) {
      firstFailure ??= first;
      continue;
    }
    const second = findCampusRoute(graph, point, to, options);
    if (!second.ok) {
      firstFailure ??= second;
      continue;
    }

    const distanceM = first.distanceM + second.distanceM;
    if (best && distanceM >= best.distanceM) continue;

    best = {
      ok: true,
      // Las dos mitades comparten el punto de la escalera: se une sin repetirlo.
      coordinates: [...first.coordinates, ...second.coordinates.slice(1)],
      distanceM,
      // Con la distancia total, no sumando los minutos ya redondeados de cada mitad.
      durationMin: Math.max(1, Math.ceil(distanceM / WALKING_SPEED_M_PER_MIN)),
      originSnapM: first.originSnapM,
      destinationSnapM: second.destinationSnapM,
      via,
      toViaM: first.distanceM,
    };
  }

  return (
    best ??
    firstFailure ?? {
      ok: false,
      reason: "NO_PATH",
      message: "No encontramos un camino que pase por la escalera.",
    }
  );
}
