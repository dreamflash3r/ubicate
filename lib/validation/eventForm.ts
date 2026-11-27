export interface EventFormCheck {
  name: string;
  startDate: string;
  endDate: string;
  showFrom?: string;
  locations: { type: string; name?: string; pins?: unknown[] }[];
}

/**
 * Valida el formulario de eventos antes de enviarlo. Devuelve un mensaje en español que dice qué
 * corregir, o null si todo está bien. Evita que el servidor responda con errores técnicos.
 */
export function validateEventForm(f: EventFormCheck): string | null {
  if (f.name.trim() === "") return "Escribe el nombre del evento.";
  if (!f.startDate) return "Falta la fecha y hora de inicio.";
  if (!f.endDate) return "Falta la fecha y hora de término.";

  const start = new Date(f.startDate).getTime();
  const end = new Date(f.endDate).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return "Alguna de las fechas no es válida. Vuelve a elegirla.";
  if (end < start) return "El evento no puede terminar antes de empezar. Revisa las fechas.";

  if (f.showFrom) {
    const show = new Date(f.showFrom).getTime();
    if (!Number.isNaN(show) && show > start) return "«Mostrar desde» debe ser antes de que empiece el evento.";
  }

  for (const [i, loc] of f.locations.entries()) {
    if (loc.type === "new" && (loc.name ?? "").trim() === "") return `Ponle nombre al lugar ${i + 1}.`;
    if (loc.type === "new" && (loc.pins?.length ?? 0) === 0) return `Marca en el mapa dónde queda el lugar ${i + 1}.`;
  }
  return null;
}
