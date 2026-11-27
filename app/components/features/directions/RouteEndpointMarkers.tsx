"use client";

import { Marker } from "react-map-gl/maplibre";

import type { Feature } from "@/lib/types";

// Origen y destino de la ruta, distintos entre sí por color, forma e ícono (no solo por color):
//  - Origen: círculo azul con un punto blanco y la etiqueta "Inicio".
//  - Paradas intermedias: cuadrado ámbar numerado en el orden de visita.
//  - Destino: pin rojo con bandera y el nombre/código del lugar.
// Solo se dibujan (no capturan el puntero) y quedan sobre los demás marcadores.
const ORIGIN_COLOR = "#1d4ed8";
const DESTINATION_COLOR = "#dc2626";

function pointOf(f: Feature): [number, number] | null {
  return f.geometry.type === "Point" ? (f.geometry.coordinates as [number, number]) : null;
}

function Label({ children, color }: { children: React.ReactNode; color: string }) {
  return (
    <span
      className="whitespace-nowrap rounded-md bg-background px-1.5 py-0.5 text-[11px] font-bold shadow-md"
      style={{ color, border: `1.5px solid ${color}` }}
    >
      {children}
    </span>
  );
}

const STOP_COLOR = "#d97706";

export default function RouteEndpointMarkers({
  origin,
  destination,
  stops = [],
}: {
  origin: Feature;
  destination: Feature;
  stops?: Feature[];
}) {
  const o = pointOf(origin);
  const d = pointOf(destination);

  return (
    <>
      {stops.map((stop, i) => {
        const c = pointOf(stop);
        if (!c) return null;
        return (
          <Marker
            key={stop.properties.identifier}
            longitude={c[0]}
            latitude={c[1]}
            anchor="center"
            style={{ pointerEvents: "none", zIndex: 6 }}
          >
            <div role="img" aria-label={`Parada ${i + 1}: ${stop.properties.name}`} className="relative">
              <div className="absolute bottom-full left-1/2 mb-1.5 -translate-x-1/2">
                <Label color={STOP_COLOR}>{stop.properties.name}</Label>
              </div>
              <div
                className="flex h-7 w-7 items-center justify-center rounded-md border-[3px] border-white text-xs font-bold text-white shadow-lg"
                style={{ background: STOP_COLOR }}
              >
                {i + 1}
              </div>
            </div>
          </Marker>
        );
      })}
      {o ? (
        <Marker longitude={o[0]} latitude={o[1]} anchor="center" style={{ pointerEvents: "none", zIndex: 6 }}>
          <div role="img" aria-label={`Inicio: ${origin.properties.name}`} className="relative">
            <div className="absolute bottom-full left-1/2 mb-1.5 flex -translate-x-1/2 flex-col items-center gap-0.5">
              <Label color={ORIGIN_COLOR}>Inicio</Label>
              <Label color={ORIGIN_COLOR}>{origin.properties.name}</Label>
            </div>
            <div
              className="flex h-7 w-7 items-center justify-center rounded-full border-[3px] border-white shadow-lg"
              style={{ background: ORIGIN_COLOR }}
            >
              <span className="h-2.5 w-2.5 rounded-full bg-white" />
            </div>
          </div>
        </Marker>
      ) : null}

      {d ? (
        <Marker longitude={d[0]} latitude={d[1]} anchor="bottom" style={{ pointerEvents: "none", zIndex: 6 }}>
          <div role="img" aria-label={`Destino: ${destination.properties.name}`} className="flex flex-col items-center">
            <Label color={DESTINATION_COLOR}>{destination.properties.name}</Label>
            <svg width="38" height="48" viewBox="0 0 38 48" className="mt-0.5 drop-shadow-lg" aria-hidden>
              <path
                d="M19 46C19 46 3 29.5 3 18.5a16 16 0 0 1 32 0C35 29.5 19 46 19 46Z"
                fill={DESTINATION_COLOR}
                stroke="#fff"
                strokeWidth="2.5"
              />
              {/* Bandera */}
              <path d="M13.5 28V10" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M13.5 10.5h12l-3.2 4.2 3.2 4.2h-12Z" fill="#fff" />
            </svg>
          </div>
        </Marker>
      ) : null}
    </>
  );
}
