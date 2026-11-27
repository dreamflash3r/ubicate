/**
 * Genera prisma/data/routes.json: las rutas "de ejemplo" que arman los administradores (pestaña Rutas).
 *   npx tsx scripts/build-routes.ts
 *
 * Cada ruta es una lista de paradas (ids de lugares que ya existen). El trazado se calcula con el mismo
 * mapa de pasillos de "Cómo llegar", encadenando un tramo entre cada par de paradas, así la línea sigue
 * los caminos reales en vez de cruzar edificios. Para cambiar o agregar una ruta, edita ROUTES y vuelve
 * a correr el script.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { findCampusRouteVia, getCampusGraph } from "../lib/routing";

interface RouteSpec {
  id: string;
  name: string;
  information: string;
  color: string;
  stops: string[];
}

const ROUTES: RouteSpec[] = [
  {
    id: "RUTA-SJ-PRIMER-DIA",
    name: "Primer día en San Joaquín",
    information:
      "Un recorrido corto para conocer lo esencial del campus: entras por Seguridad, pasas por la Escultura de las 4 caras (el punto de encuentro de la bienvenida), conoces la Biblioteca Central y terminas almorzando en el Casino Piatto Pérgola.",
    color: "#16a34a",
    stops: ["MPEIVFAQUTFBCU", "BIENVENIDA_2025-03", "BIBLIO_CS", "ALMUERZO5"],
  },
  {
    id: "RUTA-SJ-INGENIERIA",
    name: "Recorrido de Ingeniería",
    information:
      "Para quienes parten en Ingeniería: el Cafetón para un café entre clases, el Centro de Alumnos (CAI) con su sala de estudio y la Biblioteca Gauss, la más cercana para estudiar.",
    color: "#d97706",
    stops: ["FOOD_LUNCH-37631812", "CAI", "BIBLIO_MAT"],
  },
  {
    id: "RUTA-SJ-BIBLIOTECAS-MEMORIA",
    name: "Bibliotecas y Plaza por la Paz",
    information:
      "Una caminata tranquila entre dos bibliotecas, con una parada en la Plaza por la Paz, el memorial a los ejecutados y detenidos desaparecidos de la comunidad UC.",
    color: "#9333ea",
    stops: ["BIBLIO_HUM", "BIBLIO_TEO", "MKWRVJAWYGTBBR", "BIBLIO_CS"],
  },
];

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const places = JSON.parse(readFileSync(resolve(root, "prisma/data/places.json"), "utf8")).features as Array<{
  geometry: { type: "Point"; coordinates: [number, number] };
  properties: { identifier: string; name: string; campus: string };
}>;
const byId = new Map(places.map((p) => [p.properties.identifier, p]));

const graph = await getCampusGraph("SJ");
if (!graph) throw new Error("No se pudo cargar el mapa de pasillos de SJ");

const features = ROUTES.map((spec) => {
  const stops = spec.stops.map((id) => {
    const p = byId.get(id);
    if (!p || p.geometry.type !== "Point") throw new Error(`${spec.id}: la parada ${id} no existe o no es un punto`);
    return p;
  });

  const coordinates: [number, number][] = [];
  let meters = 0;
  for (let i = 0; i < stops.length - 1; i++) {
    const leg = findCampusRouteVia(graph, stops[i].geometry, stops[i + 1].geometry, []);
    if (!leg.ok) throw new Error(`${spec.id}: sin camino de ${spec.stops[i]} a ${spec.stops[i + 1]} (${leg.message})`);
    coordinates.push(...(i === 0 ? leg.coordinates : leg.coordinates.slice(1)));
    meters += leg.distanceM;
  }
  console.log(`${spec.name}: ${stops.length} paradas, ${Math.round(meters)} m, ${coordinates.length} vértices`);

  return {
    type: "Feature",
    properties: {
      identifier: spec.id,
      name: spec.name,
      information: spec.information,
      campus: "SJ",
      color: spec.color,
      enabled: true,
      placeIds: spec.stops,
    },
    geometry: { type: "LineString", coordinates },
  };
});

writeFileSync(
  resolve(root, "prisma/data/routes.json"),
  JSON.stringify({ type: "FeatureCollection", features }, null, 1) + "\n",
);
console.log("Escrito prisma/data/routes.json");
