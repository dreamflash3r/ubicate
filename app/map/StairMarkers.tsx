"use client";

import { Marker } from "react-map-gl/maplibre";

import StairsIcon from "@/app/components/ui/icons/stairsIcon";
import type { Stair } from "@/lib/floors/zones";

// Escaleras del edificio que está a la vista (ver lib/floors/zones.ts). Solo se dibujan; no capturan el
// puntero para no tapar los lugares que hay debajo.
export default function StairMarkers({ stairs }: { stairs: Stair[] }) {
  return (
    <>
      {stairs.map((stair) => (
        <Marker
          key={stair.id}
          longitude={stair.coordinates[0]}
          latitude={stair.coordinates[1]}
          style={{ pointerEvents: "none" }}
        >
          <div
            role="img"
            aria-label={stair.name}
            title={stair.name}
            className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-primary bg-background text-primary shadow-md"
          >
            <StairsIcon className="h-5 w-5" />
          </div>
        </Marker>
      ))}
    </>
  );
}
