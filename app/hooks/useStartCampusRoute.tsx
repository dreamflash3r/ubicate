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
  const { allFeatures, setSelectedPlace, hiddenPlaceIds } = useSidebar();
  const { setDirectionData } = useDirections();
  const { setNotification } = use(NotificationContext);

  return (origin: Feature, destination: Feature): boolean => {
    if (!graph) return false;
    const campus = walkwayCampusOf(destination.properties.campus);

    // Entre pisos distintos de un edificio con escaleras la ruta tiene que pasar por una de ellas.
    const requirement = stairRequirement(FLOOR_ZONES, origin, destination);
    const vias: ViaPoint[] = (requirement?.zone.stairs ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      coordinates: s.coordinates,
    }));
    const result = findCampusRouteVia(graph, origin.geometry, destination.geometry, vias);

    if (!result.ok) {
      setNotification(<DirectionErrorNotification>{result.message}</DirectionErrorNotification>);
      return false;
    }

    const line: LineFeature = {
      type: "Feature",
      properties: {},
      geometry: { type: "LineString", coordinates: result.coordinates },
    };
    const distance = Math.round(result.distanceM);

    // Baños, comida y servicios a pocos metros del camino, en el piso de salida o de llegada.
    const routeFloors = new Set([...floorsOf(origin), ...floorsOf(destination)]);
    const amenities = allFeatures.filter(
      (f) =>
        f.geometry.type === "Point" &&
        walkwayCampusOf(f.properties.campus) === campus &&
        f.properties.identifier !== origin.properties.identifier &&
        f.properties.identifier !== destination.properties.identifier &&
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

    setDirectionData(line, String(result.durationMin), distance, nearby, { origin, destination });
    setNotification(
      <DirectionSuccessNotification
        distance={distance}
        placeName={destination.properties.name}
        originName={origin.properties.name}
        notice={requirement && result.via ? stairNotice(requirement, result.via) : undefined}
        onClose={() => setDirectionData(null, null, null)}
      />,
    );

    const lngs = result.coordinates.map((c) => c[0]);
    const lats = result.coordinates.map((c) => c[1]);
    emitFlyToEvent((Math.min(...lngs) + Math.max(...lngs)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2, 17);

    setSelectedPlace(null);
    return true;
  };
}
