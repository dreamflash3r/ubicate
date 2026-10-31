"use client";

import { formatFloor } from "@/lib/floors/zones";

interface FloorSelectorProps {
  zoneName: string;
  floors: number[];
  /** Lugares por piso, para atenuar los pisos sin nada registrado. */
  counts: Map<number, number>;
  selected: number | null;
  onSelect: (floor: number | null) => void;
}

const buttonBase =
  "flex h-9 min-w-9 items-center justify-center rounded-full px-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

// Barra flotante abajo al centro, solo cuando el mapa está acercado a un edificio de varios pisos.
// En móvil sube para quedar sobre la barra inferior (4 rem); en escritorio se centra en la parte del
// mapa que el sidebar no tapa (mismo criterio que el padding de la cámara en useMapEvents).
export default function FloorSelector({ zoneName, floors, counts, selected, onSelect }: FloorSelectorProps) {
  if (floors.length === 0) return null;

  return (
    <div
      role="group"
      aria-label={`Seleccionar piso de ${zoneName}`}
      className="absolute bottom-20 left-1/2 z-10 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-1 rounded-full border border-border bg-background/95 p-1 shadow-lg backdrop-blur-md desktop:bottom-6 desktop:left-[calc(50%_+_296px)]"
    >
      <span className="hidden whitespace-nowrap pl-3 pr-1 text-xs font-medium text-muted-foreground tablet:inline">
        {zoneName} · Piso
      </span>

      <button
        type="button"
        onClick={() => onSelect(null)}
        aria-pressed={selected === null}
        className={`${buttonBase} ${selected === null ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-accent/10"}`}
      >
        Todos
      </button>

      {floors.map((floor) => {
        const count = counts.get(floor) ?? 0;
        const isSelected = selected === floor;
        return (
          <button
            key={floor}
            type="button"
            onClick={() => onSelect(floor)}
            aria-pressed={isSelected}
            aria-label={`Piso ${formatFloor(floor)}${count === 0 ? ", sin lugares registrados" : ""}`}
            title={count === 0 ? "Sin lugares registrados en este piso" : `${count} lugares`}
            className={`${buttonBase} ${
              isSelected
                ? "bg-primary text-primary-foreground"
                : `text-foreground hover:bg-accent/10 ${count === 0 ? "opacity-50" : ""}`
            }`}
          >
            {formatFloor(floor)}
          </button>
        );
      })}
    </div>
  );
}
