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
const MAX_STOPS = 4;

interface StopSlot {
  key: number;
  place: Feature | null;
}

export default function RouteSearchPanel({ onClose }: { onClose: () => void }) {
  const graph = useCampusGraph(CAMPUS);
  const startRoute = useStartCampusRoute(graph);
  const { allFeatures, hiddenPlaceIds } = useSidebar();

  const [origin, setOrigin] = useState<Feature | null>(null);
  const [destination, setDestination] = useState<Feature | null>(null);
  const [stops, setStops] = useState<StopSlot[]>([]);
  const [nextKey, setNextKey] = useState(1);
  // Cambiar esta llave remonta los campos (necesario al invertir el recorrido).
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

  const chosenStops = stops.map((s) => s.place).filter((p): p is Feature => p !== null);
  const allPoints = [origin, ...stops.map((s) => s.place), destination];
  const ids = allPoints.filter((p): p is Feature => p !== null).map((p) => p.properties.identifier);
  // Dos puntos seguidos iguales no forman un tramo; el mismo lugar más lejos en la lista sí es válido (ida y vuelta).
  const consecutiveSame = allPoints.some(
    (p, i) => p && allPoints[i + 1] && p.properties.identifier === allPoints[i + 1]!.properties.identifier,
  );
  const hasEmptyStop = stops.some((s) => s.place === null);
  const ready = Boolean(origin && destination && !consecutiveSame && !hasEmptyStop && graph && ids.length >= 2);

  const go = () => {
    if (!origin || !destination || !ready) return;
    if (startRoute(origin, destination, chosenStops)) onClose();
  };

  const addStop = () => {
    if (stops.length >= MAX_STOPS) return;
    setStops((prev) => [...prev, { key: nextKey, place: null }]);
    setNextKey((k) => k + 1);
  };

  const removeStop = (key: number) => {
    setStops((prev) => prev.filter((s) => s.key !== key));
    setFieldsKey((k) => k + 1);
  };

  const reverse = () => {
    setOrigin(destination);
    setDestination(origin);
    setStops((prev) => [...prev].reverse());
    setFieldsKey((k) => k + 1);
  };

  const canReverse = Boolean(origin || destination || chosenStops.length > 0);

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
        <div key={fieldsKey} className="space-y-2">
          {/* Cada fila lleva la misma marca que el marcador del mapa: círculo azul, cuadrado ámbar numerado, pin rojo. */}
          <div className="flex items-center gap-2">
            <span
              className="h-3.5 w-3.5 shrink-0 rounded-full border-2 border-white bg-blue-700 shadow ring-1 ring-blue-700"
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <PlaceField
                label="Origen"
                placeholder="Desde: sala, baño, casino…"
                fuse={fuse}
                value={origin}
                onChange={setOrigin}
                autoFocus
              />
            </div>
          </div>

          {stops.map((slot, i) => (
            <div key={slot.key} className="flex items-center gap-2">
              <span
                className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm bg-amber-600 text-[9px] font-bold leading-none text-white"
                aria-hidden
              >
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                <PlaceField
                  label={`Parada ${i + 1}`}
                  placeholder={`Parada ${i + 1}: sala, baño, casino…`}
                  fuse={fuse}
                  value={slot.place}
                  onChange={(place) => setStops((prev) => prev.map((s) => (s.key === slot.key ? { ...s, place } : s)))}
                  autoFocus={slot.place === null}
                />
              </div>
              <button
                type="button"
                onClick={() => removeStop(slot.key)}
                aria-label={`Quitar parada ${i + 1}`}
                title="Quitar parada"
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border text-muted-foreground hover:bg-accent/10 focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <Icons.Close className="h-3.5 w-3.5 fill-current" />
              </button>
            </div>
          ))}

          <div className="flex items-center gap-2">
            <span
              className="h-3.5 w-3.5 shrink-0 rounded-full rounded-br-none bg-red-600 ring-1 ring-red-600"
              aria-hidden
            />
            <div className="min-w-0 flex-1">
              <PlaceField
                label="Destino"
                placeholder="Hasta: código o nombre (ej. BC21)"
                fuse={fuse}
                value={destination}
                onChange={setDestination}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={addStop}
            disabled={stops.length >= MAX_STOPS}
            className="cursor-pointer rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent/10 focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            + Agregar parada{stops.length > 0 ? ` (${stops.length}/${MAX_STOPS})` : ""}
          </button>
          <button
            type="button"
            onClick={reverse}
            disabled={!canReverse}
            className="cursor-pointer rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent/10 focus:outline-none focus:ring-2 focus:ring-primary disabled:cursor-not-allowed disabled:opacity-40"
          >
            ⇅ Invertir recorrido
          </button>
        </div>

        {consecutiveSame ? <p className="text-xs text-destructive">Dos puntos seguidos son el mismo lugar.</p> : null}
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
