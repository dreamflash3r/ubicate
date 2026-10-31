"use client";

import { useId, useMemo, useState } from "react";

import Fuse from "fuse.js";

import * as Icons from "@/app/components/ui/icons/icons";
import { useSidebar } from "@/app/context/sidebarCtx";
import { useCampusGraph } from "@/app/hooks/useCampusGraph";
import { useStartCampusRoute } from "@/app/hooks/useStartCampusRoute";
import { getAccessNote } from "@/lib/places/accessNotes";
import { walkwayCampusOf } from "@/lib/routing";
import { CATEGORIES, CategoryToDisplayName, type Feature } from "@/lib/types";

const MAX_SUGGESTIONS = 6;
const CAMPUS = "SJ" as const;

function subtitleOf(f: Feature): string {
  const note = getAccessNote(f.properties.identifier)?.text;
  if (note) return note;
  const category = CategoryToDisplayName.get(f.properties.categories[0] as CATEGORIES);
  const floors = f.properties.floors?.length ? ` · Piso ${f.properties.floors.join(", ")}` : "";
  return `${category ?? "Lugar"}${floors}`;
}

interface PlaceFieldProps {
  label: string;
  placeholder: string;
  fuse: Fuse<Feature>;
  value: Feature | null;
  onChange: (place: Feature | null) => void;
  autoFocus?: boolean;
}

// Campo con autocompletado por nombre o código. Enter toma la primera sugerencia; al elegir una, el texto
// pasa a ser el nombre del lugar y se puede borrar para buscar otro.
function PlaceField({ label, placeholder, fuse, value, onChange, autoFocus }: PlaceFieldProps) {
  const id = useId();
  const [text, setText] = useState(value?.properties.name ?? "");
  const [focused, setFocused] = useState(false);

  const suggestions = useMemo(
    () =>
      !value && text.trim()
        ? fuse
            .search(text.trim())
            .slice(0, MAX_SUGGESTIONS)
            .map((r) => r.item)
        : [],
    [fuse, text, value],
  );

  const isExpanded = Boolean(focused) && suggestions.length > 0;

  const pick = (f: Feature) => {
    onChange(f);
    setText(f.properties.name);
  };

  return (
    <div className="relative">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        type="search"
        role="combobox"
        aria-expanded={isExpanded}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        autoComplete="off"
        autoFocus={autoFocus}
        value={text}
        placeholder={placeholder}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 120)}
        onChange={(e) => {
          setText(e.target.value);
          if (value) onChange(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && suggestions[0]) {
            e.preventDefault();
            pick(suggestions[0]);
          }
        }}
        className={`w-full rounded-lg border bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary ${
          value ? "border-primary font-semibold" : "border-border"
        }`}
      />
      {isExpanded ? (
        <ul
          id={`${id}-list`}
          role="listbox"
          className="mt-1 max-h-64 overflow-y-auto rounded-lg border border-border bg-background shadow-md"
        >
          {suggestions.map((f) => (
            <li key={f.properties.identifier} role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(f)}
                className="block w-full px-3 py-2 text-left hover:bg-accent/10 focus:bg-accent/10 focus:outline-none"
              >
                <span className="block text-sm font-semibold text-foreground">{f.properties.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{subtitleOf(f)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * Panel "Cómo llegar" del sidebar: origen y destino con autocompletado y un botón que calcula la ruta por
 * los pasillos del campus, sin pasar antes por la ficha de un lugar.
 */
export default function RouteSearchPanel({ onClose }: { onClose: () => void }) {
  const graph = useCampusGraph(CAMPUS);
  const startRoute = useStartCampusRoute(graph);
  const { allFeatures, hiddenPlaceIds } = useSidebar();

  const [origin, setOrigin] = useState<Feature | null>(null);
  const [destination, setDestination] = useState<Feature | null>(null);
  // Cambiar esta llave remonta los campos (necesario al intercambiar origen y destino).
  const [fieldsKey, setFieldsKey] = useState(0);

  const options = useMemo(
    () =>
      allFeatures.filter(
        (f) =>
          walkwayCampusOf(f.properties.campus) === CAMPUS &&
          !f.properties.categories.includes(CATEGORIES.CAMPUS) &&
          !f.properties.categories.includes(CATEGORIES.CUSTOM_MARK) &&
          !hiddenPlaceIds.has(f.properties.identifier),
      ),
    [allFeatures, hiddenPlaceIds],
  );
  const fuse = useMemo(
    () => new Fuse(options, { keys: ["properties.name", "properties.identifier"], threshold: 0.3 }),
    [options],
  );

  const same = origin && destination && origin.properties.identifier === destination.properties.identifier;
  const ready = Boolean(origin && destination && !same && graph);

  const go = () => {
    if (!origin || !destination || same) return;
    if (startRoute(origin, destination)) onClose();
  };

  const swap = () => {
    setOrigin(destination);
    setDestination(origin);
    setFieldsKey((k) => k + 1);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex w-full items-center justify-between px-4 py-3">
        <div>
          <h3 className="text-lg font-bold text-foreground">Cómo llegar</h3>
          <p className="text-xs text-muted-foreground">Ruta a pie dentro del campus</p>
        </div>
        <button
          onClick={onClose}
          className="group flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-primary transition hover:bg-secondary"
          aria-label="Cerrar menú"
        >
          <Icons.Close className="h-4 w-4 fill-background group-hover:fill-secondary-foreground" />
        </button>
      </div>

      <section className="w-full flex-1 space-y-3 overflow-auto px-4 pb-8 pt-4">
        <div className="flex items-start gap-2">
          {/* Marcas que repiten el código visual de los marcadores del mapa: círculo azul / pin rojo. */}
          <div className="flex flex-col items-center pt-3" aria-hidden>
            <span className="h-3 w-3 rounded-full border-2 border-white bg-blue-700 shadow ring-1 ring-blue-700" />
            <span className="my-1 h-8 w-px border-l-2 border-dotted border-muted-foreground/50" />
            <span className="h-3.5 w-3.5 rounded-full rounded-br-none bg-red-600 ring-1 ring-red-600" />
          </div>

          <div key={fieldsKey} className="min-w-0 flex-1 space-y-2">
            <PlaceField
              label="Origen"
              placeholder="Desde: sala, baño, casino…"
              fuse={fuse}
              value={origin}
              onChange={setOrigin}
              autoFocus
            />
            <PlaceField
              label="Destino"
              placeholder="Hasta: código o nombre (ej. BC21)"
              fuse={fuse}
              value={destination}
              onChange={setDestination}
            />
          </div>

          <button
            type="button"
            onClick={swap}
            disabled={!origin && !destination}
            aria-label="Intercambiar origen y destino"
            title="Intercambiar origen y destino"
            className="mt-6 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border text-foreground hover:bg-accent/10 focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-40"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path
                d="M8 4v16M8 4 4 8M8 4l4 4M16 20V4M16 20l-4-4M16 20l4-4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>

        {same ? <p className="text-xs text-destructive">El origen y el destino son el mismo lugar.</p> : null}
        {graph === null ? <p className="text-xs text-muted-foreground">Cargando los pasillos del campus…</p> : null}

        <button
          type="button"
          onClick={go}
          disabled={!ready}
          className="w-full cursor-pointer rounded-xl bg-primary py-2.5 text-sm font-semibold tracking-wide text-primary-foreground transition hover:bg-secondary focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Cómo llegar
        </button>
      </section>
    </div>
  );
}
