import { siglas, type Feature } from "@/lib/types";

/**
 * Segunda línea de un resultado de búsqueda: campus, edificio y piso. Sin esto, varios "Baño" solo se
 * distinguen por el campus y hay que saber de antemano dónde queda cada uno.
 */
export function describePlace(feature: Feature, byId: Map<string, Feature>, currentCampus?: string | null): string {
  const p = feature.properties;
  const parts: string[] = [];

  // `faculties` lista los identificadores de los edificios/áreas que contienen al lugar.
  const building = p.faculties
    .map((id) => byId.get(id))
    .find((f): f is Feature => f !== undefined && f.properties.name !== p.name);
  if (building) parts.push(building.properties.name);

  if (p.floors && p.floors.length > 0) parts.push(`Piso ${p.floors.join(", ")}`);

  // En el campus que ya se está viendo, el nombre del campus sobra.
  const campus = siglas.get(p.campus);
  if (campus && p.campus !== currentCampus) parts.push(campus);

  return parts.join(" · ");
}

/**
 * Si dos resultados quedan con nombre y descripción idénticos, les agrega un número para poder
 * distinguirlos en la lista. Devuelve un arreglo paralelo a `features`.
 */
export function describeResults(
  features: Feature[],
  byId: Map<string, Feature>,
  currentCampus?: string | null,
): string[] {
  const base = features.map((f) => describePlace(f, byId, currentCampus));
  const keys = features.map((f, i) => `${f.properties.name}|${base[i]}`);
  const total = new Map<string, number>();
  for (const k of keys) total.set(k, (total.get(k) ?? 0) + 1);

  const seen = new Map<string, number>();
  return base.map((text, i) => {
    const key = keys[i];
    if ((total.get(key) ?? 0) < 2) return text;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    return text ? `${text} · n.º ${n}` : `n.º ${n}`;
  });
}

/**
 * Pone primero los lugares del campus que se está viendo, conservando el orden de relevancia dentro de
 * cada grupo. No filtra: quien busca algo de otro campus lo sigue encontrando, debajo.
 * `firstOtherIndex` es la posición del primer resultado de otro campus (-1 si no hay separación que mostrar).
 */
export function prioritizeCampus(
  features: Feature[],
  currentCampus: string | null,
): { sorted: Feature[]; firstOtherIndex: number } {
  if (!currentCampus) return { sorted: features, firstOtherIndex: -1 };
  const here = features.filter((f) => f.properties.campus === currentCampus);
  const others = features.filter((f) => f.properties.campus !== currentCampus);
  return { sorted: [...here, ...others], firstOtherIndex: here.length > 0 && others.length > 0 ? here.length : -1 };
}
