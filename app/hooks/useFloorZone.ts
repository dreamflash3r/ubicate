import { useCallback, useMemo, useState } from "react";

import {
  FLOOR_ZONES,
  filterByFloor,
  findActiveZone,
  floorCounts,
  isInZone,
  zoneFloors,
  type FloorFeature,
  type FloorZone,
} from "@/lib/floors/zones";
import type { Feature } from "@/lib/types";

// Lo único que se usa del mapa de maplibre; así el hook no depende de su tipo completo.
interface ViewSource {
  getZoom: () => number;
  getBounds: () => { getWest: () => number; getSouth: () => number; getEast: () => number; getNorth: () => number };
}

interface Options {
  allFeatures: Feature[];
  selectedPlace: Feature | null;
  /** Falso mientras se elige un punto o se crea un lugar: ahí hay que ver todo, sin filtro por piso. */
  enabled: boolean;
}

/**
 * Selector de piso para edificios con varios pisos superpuestos (ver lib/floors/zones.ts).
 * Aparece cuando hay una zona en pantalla y se acercó lo suficiente; mientras no aparece, no se filtra nada.
 */
export function useFloorZone({ allFeatures, selectedPlace, enabled }: Options) {
  const [activeZoneId, setActiveZoneId] = useState<string | null>(null);
  const [floorByZone, setFloorByZone] = useState<Record<string, number | null>>({});

  const zone: FloorZone | null = useMemo(
    () => (enabled ? (FLOOR_ZONES.find((z) => z.id === activeZoneId) ?? null) : null),
    [enabled, activeZoneId],
  );

  const floors = useMemo(() => (zone ? zoneFloors(zone, allFeatures) : []), [zone, allFeatures]);
  const counts = useMemo(
    () => (zone ? floorCounts(zone, allFeatures) : new Map<number, number>()),
    [zone, allFeatures],
  );

  // Si la elección ya no existe (cambiaron los datos), se vuelve a "Todos".
  const stored = zone ? (floorByZone[zone.id] ?? null) : null;
  const selectedFloor = stored !== null && floors.includes(stored) ? stored : null;

  const updateView = useCallback((map: ViewSource) => {
    const b = map.getBounds();
    const next = findActiveZone(FLOOR_ZONES, map.getZoom(), [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]);
    // Mismo valor => React no vuelve a renderizar, así que se puede llamar en cada cuadro del movimiento.
    setActiveZoneId(next?.id ?? null);
  }, []);

  const setFloor = useCallback(
    (floor: number | null) => {
      if (!zone) return;
      setFloorByZone((prev) => ({ ...prev, [zone.id]: floor }));
    },
    [zone],
  );

  // Al elegir un lugar de otro piso (buscándolo o tocándolo) el selector salta a su piso; si no, el lugar
  // elegido desaparecería del mapa. Se evalúa solo cuando cambia la selección o la zona activa: cambiar de
  // piso a mano con la ficha abierta no debe devolverte al piso del lugar. (Es el patrón de "ajustar estado
  // al cambiar una entrada" de React, sin efecto, para que no haya un cuadro con el piso equivocado.)
  const followKey = zone && selectedPlace ? `${zone.id}:${selectedPlace.properties.identifier}` : null;
  const [followedKey, setFollowedKey] = useState<string | null>(null);
  if (followKey !== followedKey) {
    setFollowedKey(followKey);
    if (zone && selectedPlace && selectedFloor !== null && isInZone(selectedPlace as FloorFeature, zone)) {
      const placeFloors = (selectedPlace.properties.floors ?? []).filter((f) => Number.isInteger(f));
      if (placeFloors.length > 0 && !placeFloors.includes(selectedFloor)) {
        setFloorByZone((prev) => ({ ...prev, [zone.id]: placeFloors[0] }));
      }
    }
  }

  const filterFeatures = useCallback(
    <T extends FloorFeature>(features: T[]) => filterByFloor(features, zone, selectedFloor),
    [zone, selectedFloor],
  );

  return { zone, floors, counts, selectedFloor, setFloor, updateView, filterFeatures };
}
