import { prisma } from "@/lib/prisma";
import { generateSuggestionCode } from "@/lib/suggestions/code";

export type SuggestionStatus = "PENDING" | "APPROVED" | "REJECTED";

/**
 * Registra una propuesta y devuelve su código. Nunca lanza: si la tabla aún no existe (migración sin
 * aplicar) la propuesta igual se guarda y el formulario simplemente no muestra código.
 */
export async function createSuggestion(input: {
  placeId: string;
  placeName: string;
  kind: "new" | "edit";
}): Promise<string | null> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = generateSuggestionCode();
    try {
      await prisma.suggestion.create({ data: { code, ...input } });
      return code;
    } catch (error) {
      if ((error as { code?: string })?.code === "P2002") continue; // colisión de código: reintentar
      console.error("No se pudo registrar la sugerencia:", error);
      return null;
    }
  }
  return null;
}

/** Marca como resuelta la propuesta pendiente de ese lugar. Nunca lanza. */
export async function resolveSuggestion(placeId: string, status: "APPROVED" | "REJECTED", note?: string) {
  try {
    await prisma.suggestion.updateMany({
      where: { placeId, status: "PENDING" },
      data: { status, note: note?.trim() || null, resolvedAt: new Date() },
    });
  } catch (error) {
    console.error("No se pudo actualizar la sugerencia:", error);
  }
}

export async function getSuggestionByCode(code: string) {
  return prisma.suggestion.findUnique({
    where: { code },
    select: { placeName: true, kind: true, status: true, note: true, createdAt: true, resolvedAt: true },
  });
}
