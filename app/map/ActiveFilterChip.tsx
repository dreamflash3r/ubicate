"use client";

import { FILTER_TITLES } from "@/app/components/features/filters/pills/PillFilter";
import { useMapPicking } from "@/app/context/mapPickingCtx";
import { useSidebar } from "@/app/context/sidebarCtx";

/**
 * Rótulo sobre el mapa con el filtro que está dibujando los lugares ("Mostrando: Salas de clases"),
 * con una x para quitarlo. Sin esto, cerrar el panel de búsqueda deja el filtro activo sin ninguna señal
 * y la persona no sabe por qué faltan lugares ni cómo cambiarlo.
 */
export default function ActiveFilterChip() {
  const { activeFilters, setActiveFilters } = useSidebar();
  const { isPicking, isCreatingPlace, isForRoute } = useMapPicking();
  // Mientras se edita el mapa (colocar un punto, dibujar una ruta) el filtro no pinta nada: se oculta.
  if (isPicking || isCreatingPlace || isForRoute) return null;
  const names = activeFilters.map((f) => FILTER_TITLES.get(f) ?? f);

  if (names.length === 0) {
    return (
      <div className="pointer-events-none w-fit rounded-lg bg-background/95 px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-md">
        Sin filtro · elige uno en Buscar
      </div>
    );
  }

  return (
    <div
      className="pointer-events-auto flex w-fit max-w-[16rem] items-center gap-2 rounded-lg bg-background/95 py-1 pl-3 pr-1 text-xs shadow-md"
      role="status"
      aria-label={`Filtro activo: ${names.join(", ")}`}
    >
      <span className="text-muted-foreground">Mostrando:</span>
      <span className="truncate font-semibold text-foreground">{names.join(", ")}</span>
      <button
        type="button"
        onClick={() => setActiveFilters([])}
        aria-label="Quitar filtro"
        title="Quitar filtro"
        className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground hover:bg-secondary focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2"
      >
        <span aria-hidden>×</span>
      </button>
    </div>
  );
}
