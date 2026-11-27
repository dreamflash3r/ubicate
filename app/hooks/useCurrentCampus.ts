"use client";

import { useSearchParams } from "next/navigation";

import { useMemo } from "react";

import { siglas } from "@/lib/types";

// El campus circula en dos formatos: sigla ("SJ", lo que guardan lugares y rutas) y nombre largo
// ("SanJoaquin", lo que pone ?campus=). `siglas` traduce el largo a sigla.
function toCampusSigla(value: string | null): string | null {
  if (!value) return null;
  if (value.length === 2) return value.toUpperCase();
  return siglas.get(value) ?? null;
}

/** Sigla del campus que se está viendo (?campus= o el campus por defecto guardado), o null si no se sabe. */
export function useCurrentCampus(): string | null {
  const params = useSearchParams();
  return useMemo(() => {
    const fromParam = toCampusSigla(params.get("campus"));
    if (fromParam) return fromParam;
    if (typeof window === "undefined") return null;
    try {
      return toCampusSigla(localStorage.getItem("defaultCampus"));
    } catch {
      return null;
    }
  }, [params]);
}
