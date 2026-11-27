"use client";

import { createContext, useContext, ReactNode, useMemo, useState } from "react";

import { amenityCategoryOf } from "@/lib/routing/nearby";
import { Feature, LineFeature } from "@/lib/types";

export interface RouteEndpoints {
  origin: Feature;
  destination: Feature;
  /** Paradas intermedias, en orden de visita. */
  stops?: Feature[];
}

interface DirectionsContextType {
  route: LineFeature | null;
  duration: string | null;
  distance: number | null;
  /** Lugares (baños, comida, servicios) que quedan cerca de la ruta, en orden de recorrido. */
  nearby: Feature[];
  /** Inicio y destino de la ruta en curso (para dibujar sus marcadores). */
  endpoints: RouteEndpoints | null;
  /** Categorías elegidas para filtrar `nearby`; vacío = se muestran todas. */
  nearbyFilter: ReadonlySet<string>;
  toggleNearbyCategory: (category: string) => void;
  /** `nearby` ya filtrado: lo que se dibuja en el mapa y se lista en la notificación. */
  visibleNearby: Feature[];
  setDirectionData: (
    direction: LineFeature | null,
    duration: string | null,
    distance: number | null,
    nearby?: Feature[],
    endpoints?: RouteEndpoints | null,
  ) => void;
}

const DirectionsContext = createContext<DirectionsContextType | undefined>(undefined);

export function DirectionsProvider({ children }: { children: ReactNode }) {
  const [route, setRoute] = useState<LineFeature | null>(null);
  const [duration, setDuration] = useState<string | null>(null);
  const [distance, setDistance] = useState<number | null>(null);
  const [nearby, setNearby] = useState<Feature[]>([]);
  const [endpoints, setEndpoints] = useState<RouteEndpoints | null>(null);
  const [nearbyFilter, setNearbyFilter] = useState<ReadonlySet<string>>(new Set());

  const toggleNearbyCategory = (category: string) =>
    setNearbyFilter((prev) => {
      const next = new Set(prev);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });

  const visibleNearby = useMemo(
    () =>
      nearbyFilter.size === 0
        ? nearby
        : nearby.filter((f) => nearbyFilter.has(amenityCategoryOf(f.properties.categories) ?? "")),
    [nearby, nearbyFilter],
  );

  const setDirectionData = (
    route: LineFeature | null,
    duration: string | null,
    distance: number | null,
    nearby: Feature[] = [],
    endpoints: RouteEndpoints | null = null,
  ) => {
    setRoute(route);
    setDuration(duration);
    setDistance(distance);
    setNearby(nearby);
    setEndpoints(endpoints);
    setNearbyFilter(new Set());
  };

  return (
    <DirectionsContext.Provider
      value={{
        route,
        duration,
        distance,
        nearby,
        endpoints,
        nearbyFilter,
        toggleNearbyCategory,
        visibleNearby,
        setDirectionData: setDirectionData,
      }}
    >
      {children}
    </DirectionsContext.Provider>
  );
}

export const useDirections = (): DirectionsContextType => {
  const context = useContext(DirectionsContext);
  if (!context) {
    throw new Error("useDirections must be used within a DirectionsProvider");
  }
  return context;
};
