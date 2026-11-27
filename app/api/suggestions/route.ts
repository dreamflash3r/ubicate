import { NextRequest, NextResponse } from "next/server";

import { getSuggestionByCode } from "@/lib/db/suggestions";
import { normalizeSuggestionCode } from "@/lib/suggestions/code";

// Consulta pública y de solo lectura: devuelve únicamente el estado de UNA propuesta, identificada
// por su código aleatorio (el código hace de llave; no hay cuentas). Nunca expone autor ni geometría.
export async function GET(request: NextRequest) {
  const code = normalizeSuggestionCode(request.nextUrl.searchParams.get("code") ?? "");
  if (!code) {
    return NextResponse.json({ message: "El código debe tener 8 caracteres, por ejemplo K7QM-3WZP." }, { status: 400 });
  }

  try {
    const suggestion = await getSuggestionByCode(code);
    if (!suggestion) {
      return NextResponse.json({ message: "No encontramos una sugerencia con ese código." }, { status: 404 });
    }
    return NextResponse.json(suggestion, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Error in GET /api/suggestions:", error);
    return NextResponse.json({ message: "No se pudo consultar el estado. Intenta de nuevo." }, { status: 500 });
  }
}

export const runtime = "nodejs";
