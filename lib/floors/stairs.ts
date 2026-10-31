// Cuándo una ruta tiene que pasar por una escalera, y cómo se le avisa a la persona.
// Lógica pura (sin React ni maplibre) para poder probarla sin navegador.

import { formatFloor, isInZone, type FloorFeature, type FloorZone, type Stair } from "./zones";

/** El piso de la calle. Todo lo que está fuera de una zona con escaleras se considera a este nivel. */
export const GROUND_FLOOR = 1;

export interface StairRequirement {
  zone: FloorZone;
  /** Piso desde donde se sale y piso al que hay que llegar. */
  fromFloor: number;
  toFloor: number;
}

/** Pisos en que está un lugar. Fuera de la zona, o sin piso registrado, se asume el piso de la calle. */
export function levelsOf(feature: FloorFeature, zone: FloorZone): number[] {
  if (!isInZone(feature, zone)) return [GROUND_FLOOR];
  const floors = (feature.properties.floors ?? []).filter((f) => Number.isInteger(f));
  return floors.length > 0 ? floors : [GROUND_FLOOR];
}

/**
 * ¿Esta ruta cambia de piso dentro de un edificio con escaleras? Si algún extremo está en la zona y no
 * comparten ningún piso, sí. Si no (mismo piso, o ningún extremo en un edificio con escaleras), devuelve
 * null y la ruta es la normal. Cuenta tanto subir como bajar.
 */
export function stairRequirement(zones: FloorZone[], from: FloorFeature, to: FloorFeature): StairRequirement | null {
  const withStairs = zones.filter((z) => (z.stairs?.length ?? 0) > 0);
  const zone = withStairs.find((z) => isInZone(to, z)) ?? withStairs.find((z) => isInZone(from, z));
  if (!zone) return null;

  const fromLevels = levelsOf(from, zone);
  const toLevels = levelsOf(to, zone);
  if (fromLevels.some((f) => toLevels.includes(f))) return null;

  // Si un lugar está en varios pisos se toma el par más cercano: es el que menos escalera obliga a usar.
  let best: [number, number] | null = null;
  for (const a of fromLevels) {
    for (const b of toLevels) {
      if (!best || Math.abs(a - b) < Math.abs(best[0] - best[1])) best = [a, b];
    }
  }
  if (!best) return null;
  return { zone, fromFloor: best[0], toFloor: best[1] };
}

/** Aviso que ve la persona cuando la ruta la manda por una escalera. */
export function stairNotice(requirement: StairRequirement, stair: Pick<Stair, "name">): string {
  const verb = requirement.toFloor > requirement.fromFloor ? "subir" : "bajar";
  return `Esta ruta pasa por la ${stair.name} para ${verb} al piso ${formatFloor(requirement.toFloor)}.`;
}
