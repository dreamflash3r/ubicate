"use client";

import { useMemo, useState } from "react";

import Fuse from "fuse.js";

import { useSidebar } from "@/app/context/sidebarCtx";
import { useCampusGraph } from "@/app/hooks/useCampusGraph";
import { useStartCampusRoute } from "@/app/hooks/useStartCampusRoute";
import { walkwayCampusOf } from "@/lib/routing";
import { CATEGORIES, type Feature } from "@/lib/types";

import { Button } from "../../ui/button";
import * as Icons from "../../ui/icons/icons";

const MAX_RESULTS = 6;

/**
 * "Cómo llegar" dentro del campus: la persona elige el punto de partida (otro lugar del mapa) y la ruta
 * se calcula sobre los pasillos mapeados en data/walkways. No usa GPS ni red.
 */
export default function CampusDirections({ place }: { place: Feature }) {
  const campus = walkwayCampusOf(place.properties.campus);
  const graph = useCampusGraph(campus);
  const { allFeatures } = useSidebar();
  const startRoute = useStartCampusRoute(graph);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const origins = useMemo(
    () =>
      allFeatures.filter(
        (f) =>
          walkwayCampusOf(f.properties.campus) === campus &&
          f.properties.identifier !== place.properties.identifier &&
          !f.properties.categories.includes(CATEGORIES.CAMPUS) &&
          !f.properties.categories.includes(CATEGORIES.CUSTOM_MARK),
      ),
    [allFeatures, campus, place.properties.identifier],
  );

  const fuse = useMemo(() => new Fuse(origins, { keys: ["properties.name"], threshold: 0.3 }), [origins]);
  const matches = useMemo(
    () =>
      query.trim()
        ? fuse
            .search(query)
            .slice(0, MAX_RESULTS)
            .map((r) => r.item)
        : [],
    [fuse, query],
  );

  // Sin pasillos mapeados no hay nada que ofrecer: mejor no mostrar el botón que mostrar uno que falla.
  if (!campus || !graph || graph.edges.length === 0) return null;

  const handleSelectOrigin = (origin: Feature) => {
    startRoute(origin, place);
  };

  return (
    <div className="space-y-2">
      <Button
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label="Cómo llegar a este lugar desde otro punto del campus"
        variant="mapPrimary"
        className="flex w-full items-center justify-center gap-3 rounded-xl py-3"
      >
        <Icons.Directions className="h-5 w-5" />
        <span className="text-sm font-semibold tracking-wide">Cómo llegar</span>
      </Button>

      {open ? (
        <div className="space-y-2 rounded-xl border border-border/80 bg-accent/5 p-3">
          <label htmlFor="campus-directions-origin" className="text-xs font-semibold text-foreground">
            ¿Desde dónde sales?
          </label>
          <input
            id="campus-directions-origin"
            type="search"
            autoFocus
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Busca una sala, un edificio, un casino…"
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
          />

          {query.trim() && matches.length === 0 ? (
            <p className="px-1 text-xs text-muted-foreground">No encontramos ese lugar en este campus.</p>
          ) : null}

          {matches.length > 0 ? (
            <ul className="divide-y divide-border/60 overflow-hidden rounded-lg border border-border/60 bg-background">
              {matches.map((origin) => (
                <li key={origin.properties.identifier}>
                  <button
                    type="button"
                    onClick={() => handleSelectOrigin(origin)}
                    className="w-full px-3 py-2 text-left text-sm text-foreground hover:bg-accent/10 focus:bg-accent/10 focus:outline-none"
                  >
                    {origin.properties.name}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
