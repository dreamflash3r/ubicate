"use client";

import { Marker } from "react-map-gl/maplibre";

import MarkerIcon from "@/app/components/ui/icons/markerIcon";
import { CATEGORIES, type Feature } from "@/lib/types";

// Resalta sobre el mapa los lugares que quedan en el camino de la ruta: círculo con el ícono de su
// categoría y el nombre arriba (el rótulo normal del marcador queda abajo). Solo se dibujan; no capturan
// el puntero, así el marcador normal de abajo sigue siendo clicable.
export default function NearbyOnRouteMarkers({ places }: { places: Feature[] }) {
  return (
    <>
      {places.map((place) => {
        if (place.geometry.type !== "Point") return null;
        const [lng, lat] = place.geometry.coordinates as [number, number];
        const category = (place.properties.categories[0] ?? "other") as CATEGORIES;
        return (
          <Marker
            key={place.properties.identifier}
            longitude={lng}
            latitude={lat}
            style={{ pointerEvents: "none", zIndex: 5 }}
          >
            <div role="img" aria-label={`${place.properties.name}, en el camino`} className="relative">
              <span
                className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap rounded-md bg-background/90 px-1.5 py-0.5 text-[11px] font-bold text-primary shadow"
                aria-hidden
              >
                {place.properties.name}
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-background bg-primary shadow-[0_0_0_3px_rgba(0,0,0,0.25)]">
                <MarkerIcon label={category} classname="h-5 w-5 fill-background text-background" />
              </div>
            </div>
          </Marker>
        );
      })}
    </>
  );
}
