"use client";

import { useState } from "react";

import { normalizeSuggestionCode } from "@/lib/suggestions/code";

type Status = "PENDING" | "APPROVED" | "REJECTED";

interface SuggestionResult {
  placeName: string;
  kind: string;
  status: Status;
  note: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

const STATUS_VIEW: Record<Status, { label: string; className: string; help: string }> = {
  PENDING: {
    label: "Pendiente de revisión",
    className: "bg-amber-100 text-amber-900",
    help: "Un administrador aún no la revisa. Normalmente toma hasta 1 semana.",
  },
  APPROVED: {
    label: "Aprobada",
    className: "bg-green-100 text-green-900",
    help: "Ya está aplicada en el mapa.",
  },
  REJECTED: {
    label: "Rechazada",
    className: "bg-red-100 text-red-900",
    help: "No se publicó en el mapa.",
  },
};

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("es-CL", { day: "numeric", month: "long", year: "numeric" });

export default function SuggestionStatusLookup() {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SuggestionResult | null>(null);

  const search = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    setResult(null);
    const code = normalizeSuggestionCode(input);
    if (!code) {
      setError("El código tiene 8 letras y números, por ejemplo K7QM-3WZP.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/suggestions?code=${code}`, { cache: "no-store" });
      const body = (await res.json().catch(() => ({}))) as Partial<SuggestionResult> & { message?: string };
      if (!res.ok) {
        setError(body?.message ?? "No se pudo consultar. Intenta de nuevo.");
      } else {
        setResult(body as SuggestionResult);
      }
    } catch {
      setError("No hay conexión. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  const view = result ? STATUS_VIEW[result.status] : null;

  return (
    <div className="rounded-lg border border-border p-4 space-y-3">
      <div>
        <h4 className="font-semibold text-foreground">Revisar mi sugerencia</h4>
        <p className="text-xs text-muted-foreground">
          Escribe el código que te mostramos al enviarla para saber si ya fue aprobada.
        </p>
      </div>
      <form onSubmit={search} className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="K7QM-3WZP"
          maxLength={12}
          autoCapitalize="characters"
          autoComplete="off"
          aria-label="Código de la sugerencia"
          className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 font-mono text-sm uppercase tracking-wider text-foreground"
        />
        <button
          type="submit"
          disabled={loading || input.trim() === ""}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground cursor-pointer disabled:opacity-50"
        >
          {loading ? "Buscando…" : "Consultar"}
        </button>
      </form>
      {error ? (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      ) : null}
      {result && view ? (
        <div className="space-y-2 rounded-md bg-muted/40 p-3 text-sm">
          <p className="font-medium text-foreground">
            {result.kind === "edit" ? "Edición de " : ""}
            {result.placeName}
          </p>
          <span className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${view.className}`}>
            {view.label}
          </span>
          <p className="text-muted-foreground">{view.help}</p>
          {result.note ? <p className="text-foreground">Nota del administrador: {result.note}</p> : null}
          <p className="text-xs text-muted-foreground">
            Enviada el {formatDate(result.createdAt)}
            {result.resolvedAt ? ` · Resuelta el ${formatDate(result.resolvedAt)}` : ""}
          </p>
        </div>
      ) : null}
    </div>
  );
}
