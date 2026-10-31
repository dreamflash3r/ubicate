/**
 * Fichas de acceso: una indicación corta de cómo ubicar físicamente un lugar al llegar al edificio
 * ("a la vuelta del Achoclonados", "junto a la entrada del CAI"). Se muestran en el panel del lugar.
 *
 * Para agregar una: poner el `identifier` del lugar (prisma/data/*.json) y el texto. Eso es todo.
 * Opcional: `entrance` (por dónde se entra) y `elevator` (indicación de ascensor), que se muestran
 * como líneas aparte bajo el texto principal.
 */
export type AccessNote = {
  text: string;
  entrance?: string;
  elevator?: string;
};

export const ACCESS_NOTES: Readonly<Record<string, AccessNote>> = {
  // Baño esquina superior izquierda del edificio de Ingeniería
  BANO10: { text: "Este baño se encuentra a la vuelta del Achoclonados." },
  // Baño del costado izquierdo, al medio
  BANO24: { text: "Este baño se encuentra junto a la entrada del CAI." },
  // Castaño cercano al Achoclonados
  ALMUERZO4: {
    text: "Este Castaño se encuentra en un patio con un techo de madera, al frente del Achoclonados.",
  },
};

export function getAccessNote(identifier: string | undefined | null): AccessNote | null {
  if (!identifier) return null;
  return ACCESS_NOTES[identifier] ?? null;
}
