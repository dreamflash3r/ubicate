/**
 * Limpieza y validación del formulario de lugares ANTES de enviarlo al servidor.
 *
 * Sin esto, un piso repetido llegaba a Postgres como `Unique constraint failed on ("placeId","floorId")`
 * y un piso vacío como `Invalid input: expected number, received string`: errores internos que no dicen
 * qué campo corregir. Aquí lo evitable se arregla solo (repetidos y vacíos) y lo que la persona tiene que
 * decidir se le dice en español, junto al campo.
 */

export interface PlaceFormValues {
  name: string;
  information: string;
  categories: string[];
  floors: (number | "")[];
}

export interface PlaceFormErrors {
  name?: string;
  categories?: string;
  floors?: string;
}

export interface CleanedPlaceForm {
  data: { name: string; information: string; categories: string[]; floors: number[] };
  errors: PlaceFormErrors;
  ok: boolean;
}

const unique = <T>(items: T[]): T[] => [...new Set(items)];

/**
 * Quita lo que no aporta (categorías o pisos vacíos, repetidos) y valida lo que sí hay que corregir.
 * `requireFloor`: un lugar de un solo punto necesita al menos un piso (lo exige el servidor).
 */
export function cleanPlaceForm(values: PlaceFormValues, options: { requireFloor: boolean }): CleanedPlaceForm {
  const categories = unique(values.categories.map((c) => c.trim()).filter((c) => c !== ""));
  const floors = unique(values.floors.filter((f): f is number => typeof f === "number" && Number.isFinite(f)));
  const name = values.name.trim();

  const errors: PlaceFormErrors = {};
  if (name === "") errors.name = "Escribe un nombre para la ubicación.";
  if (categories.length === 0) errors.categories = "Elige al menos una categoría.";
  if (options.requireFloor && floors.length === 0) errors.floors = "Indica en qué piso está (por ejemplo 1).";

  return {
    data: { name, information: values.information, categories, floors },
    errors,
    ok: Object.keys(errors).length === 0,
  };
}

/** Primer piso libre (1, 2, 3…) que no esté ya en la lista: lo que agrega "+ Agregar otro piso". */
export function nextFreeFloor(floors: (number | "")[]): number {
  const used = new Set(floors.filter((f): f is number => typeof f === "number"));
  let candidate = 1;
  while (used.has(candidate)) candidate++;
  return candidate;
}

/**
 * Traduce los errores técnicos que aún pudieran llegar del servidor a algo que la persona entienda.
 * Es la red de seguridad: lo normal es que `cleanPlaceForm` ya haya evitado el error.
 */
export function friendlyApiError(raw: unknown): string {
  const text = typeof raw === "string" ? raw : "";

  if (/unique constraint/i.test(text) && /floorId/i.test(text))
    return "Hay un piso repetido. Quita el duplicado e inténtalo de nuevo.";
  if (/unique constraint/i.test(text) && /categoryId/i.test(text))
    return "Elegiste la misma categoría dos veces. Quita una e inténtalo de nuevo.";
  if (/expected number, received string/i.test(text)) return "Hay un piso vacío. Escribe un número o quita ese piso.";
  if (/foreign key constraint/i.test(text)) return "Alguna de las categorías no es válida. Vuelve a elegirlas.";
  // Mensajes técnicos de Prisma/Zod que no dicen qué corregir.
  if (/prisma|invocation|invalid input|constraint/i.test(text)) {
    return "No pudimos guardar los datos. Revisa el nombre, las categorías y los pisos e inténtalo de nuevo.";
  }
  return text || "Ha ocurrido un error. Inténtalo de nuevo.";
}
