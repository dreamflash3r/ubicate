import { randomBytes } from "crypto";

// Sin 0/O/1/I/L para que el código se pueda dictar o copiar a mano sin confusiones.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;

export function generateSuggestionCode(): string {
  const bytes = randomBytes(CODE_LENGTH);
  let out = "";
  for (let i = 0; i < CODE_LENGTH; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

/** Acepta "abcd-efgh", " ABCD EFGH ", etc. Devuelve null si no puede ser un código válido. */
export function normalizeSuggestionCode(input: string): string | null {
  const clean = input.toUpperCase().replace(/[\s-]/g, "");
  if (clean.length !== CODE_LENGTH) return null;
  for (const ch of clean) if (!ALPHABET.includes(ch)) return null;
  return clean;
}

export function formatSuggestionCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}
