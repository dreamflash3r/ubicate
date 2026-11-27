"use client";

import { use } from "react";

import DirectionSuccessNotification from "@/app/components/features/notifications/directionSuccessNotification";
import DirectionErrorNotification from "@/app/components/features/notifications/ErrorNotification";
import { useDirections } from "@/app/context/directionsCtx";
import { NotificationContext } from "@/app/context/notificationCtx";
import { useSidebar } from "@/app/context/sidebarCtx";
import { emitFlyToEvent } from "@/lib/events/customEvents";
import { stairNotice, stairRequirement } from "@/lib/floors/stairs";
import { FLOOR_ZONES } from "@/lib/floors/zones";
import {
  findCampusRouteVia,
  placesAlongRoute,
  ROUTE_AMENITY_CATEGORIES,
  ROUTE_AMENITY_MAX_OFF_ROUTE_M,
  walkwayCampusOf,
  WALKING_SPEED_M_PER_MIN,
  type CampusGraph,
  type ViaPoint,
} from "@/lib/routing";
import type { Feature, LineFeature } from "@/lib/types";

const MAX_NEARBY = 6;
const GROUND_FLOOR = 1;

const floorsOf = (f: Feature): number[] => (f.properties.floors?.length ? f.properties.floors : [GROUND_FLOOR]);

/**
 * Calcula y dibuja la ruta origen → destino sobre los pasillos del campus (escaleras obligatorias entre
 * pisos, lugares "en el camino", notificación). Lo usan el botón "Cómo llegar" de la ficha y el buscador
 * de origen-destino. Devuelve `true` si la ruta se dibujó.
 */
export function useStartCampusRoute(graph: CampusGraph | null) {
  const { allFeatures, setSelectedPlace, setSelectedRoute, hiddenPlaceIds } = useSidebar();
  const { setDirectionData } = useDirections();
  const { setNotification } = use(NotificationContext);

  return (origin: Feature, destination: Feature, stops: Feature[] = []): boolean => {
    if (!graph) return false;
    const campus = walkwayCampusOf(destination.properties.campus);
    const points = [origin, ...stops, destination];

    // Un tramo entre cada par de puntos consecutivos. Entre pisos distintos de un edificio con escaleras
    // el tramo tiene que pasar por una de ellas (y se avisa).
    const coordinates: [number, number][] = [];
    const notices: string[] = [];
    let distanceM = 0;
    for (let i = 0; i < points.length - 1; i++) {
      const from = points[i];
      const to = points[i + 1];
      const requirement = stairRequirement(FLOOR_ZONES, from, to);
      const vias: ViaPoint[] = (requirement?.zone.stairs ?? []).map((s) => ({
        id: s.id,
        name: s.name,
        coordinates: s.coordinates,
      }));
      const leg = findCampusRouteVia(graph, from.geometry, to.geometry, vias);

      if (!leg.ok) {
        const where = points.length > 2 ? ` (tramo ${i + 1}: ${from.properties.name} → ${to.properties.name})` : "";
        setNotification(<DirectionErrorNotification>{leg.message + where}</DirectionErrorNotification>);
        return false;
      }
      coordinates.push(...(i === 0 ? leg.coordinates : leg.coordinates.slice(1)));
      distanceM += leg.distanceM;
      if (requirement && leg.via) {
        const notice = stairNotice(requirement, leg.via);
        if (!notices.includes(notice)) notices.push(notice);
      }
    }

    const line: LineFeature = {
      type: "Feature",
      properties: {},
      geometry: { type: "LineString", coordinates },
    };
    const distance = Math.round(distanceM);
    const result = { coordinates };

    // Baños, comida y servicios a pocos metros del camino, en el piso de salida o de llegada.
    const routeFloors = new Set(points.flatMap(floorsOf));
    const amenities = allFeatures.filter(
      (f) =>
        f.geometry.type === "Point" &&
        walkwayCampusOf(f.properties.campus) === campus &&
        !points.some((p) => p.properties.identifier === f.properties.identifier) &&
        !hiddenPlaceIds.has(f.properties.identifier) &&
        f.properties.categories.some((c) => ROUTE_AMENITY_CATEGORIES.includes(c)) &&
        floorsOf(f).some((fl) => routeFloors.has(fl)),
    );
    const nearby = placesAlongRoute(
      result.coordinates,
      amenities,
      (f) => f.geometry.coordinates as [number, number],
      ROUTE_AMENITY_MAX_OFF_ROUTE_M,
    )
      .slice(0, MAX_NEARBY)
      .map((n) => n.item);

    setDirectionData(line, String(Math.max(1, Math.ceil(distance / WALKING_SPEED_M_PER_MIN))), distance, nearby, {
      origin,
      destination,
      stops,
    });
    setNotification(
      <DirectionSuccessNotification
        distance={distance}
        placeName={destination.properties.name}
        originName={origin.properties.name}
        notices={notices}
        stopNames={stops.map((st) => st.properties.name)}
        onClose={() => setDirectionData(null, null, null)}
      />,
    );

    const lngs = result.coordinates.map((c) => c[0]);
    const lats = result.coordinates.map((c) => c[1]);
    emitFlyToEvent((Math.min(...lngs) + Math.max(...lngs)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2, 17);

    setSelectedPlace(null);
    // Dos rutas encima se confundirían: al calcular una ruta propia se suelta la ruta especial dibujada.
    setSelectedRoute(null);
    return true;
  };
}
