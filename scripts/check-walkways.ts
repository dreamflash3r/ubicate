/**
 * Revisa el mapa de pasillos de un campus antes de publicarlo:
 *   npx tsx scripts/check-walkways.ts SJ
 *
 * Reporta cuántos nodos/aristas salen, qué lugares quedan lejos de un pasillo o pegados a un pedazo
 * desconectado del principal, y cuánto "campo traviesa" hay entre los lugares y su pasillo más cercano.
 * Termina con código 1 solo si hay lugares sin ruta posible; los pedazos sueltos sin lugares (bordes
 * del campus) se informan pero no son un problema.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { buildCampusGraph, connectedComponents, extractWalkways, snapToNetwork } from "../lib/routing";

const campus = process.argv[2] ?? "SJ";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MAX_SNAP_M = Number(process.env.MAX_SNAP_M ?? 80);

const walkways = JSON.parse(readFileSync(resolve(root, `data/walkways/${campus}.json`), "utf8"));
const places = JSON.parse(readFileSync(resolve(root, "data/places.json"), "utf8")).features as Array<{
  geometry: { type: string; coordinates: any };
  properties: { name: string; campus: string; categories: string[] };
}>;

const { lines, levels } = extractWalkways(walkways);
const graph = buildCampusGraph(lines, { levels });
console.log(`Campus ${campus}: ${lines.length} líneas → ${graph.nodes.length} nodos, ${graph.edges.length} aristas`);

if (graph.edges.length === 0) {
  console.log(
    `La red está vacía. Genérala con: npx tsx scripts/extract-walkways.ts ${campus}  (o dibújala, ver docs/WALKWAYS.md)`,
  );
  process.exit(0);
}

const { componentOf, sizes } = connectedComponents(graph);
const main = sizes.indexOf(Math.max(...sizes));
console.log(`Componentes conexas: ${sizes.length} (principal: ${sizes[main]} de ${graph.nodes.length} nodos)`);

const aliases = campus === "SJ" ? ["SJ", "SanJoaquin"] : [campus];
const inCampus = places.filter(
  (p) => aliases.includes(p.properties.campus) && !p.properties.categories.includes("campus"),
);

const farList: string[] = [];
const strandedByComponent = new Map<number, string[]>();
const snapDistances: number[] = [];
let checked = 0;

for (const place of inCampus) {
  let coord: [number, number];
  if (place.geometry.type === "Point") coord = place.geometry.coordinates;
  else if (place.geometry.type === "Polygon") coord = place.geometry.coordinates[0][0];
  else continue;
  checked++;

  const snap = snapToNetwork(graph, graph.projection.toXY(coord), MAX_SNAP_M);
  if (!snap) {
    farList.push(place.properties.name);
    continue;
  }
  snapDistances.push(snap.distance);
  const component = componentOf[graph.edges[snap.edge].a];
  if (component !== main) {
    const list = strandedByComponent.get(component) ?? [];
    list.push(place.properties.name);
    strandedByComponent.set(component, list);
  }
}

const stranded = [...strandedByComponent.values()].flat();
const emptyIslands = sizes.length - 1 - strandedByComponent.size;

console.log(`\nLugares revisados: ${checked}`);
console.log(`  a más de ${MAX_SNAP_M} m de cualquier pasillo: ${farList.length}`);
farList.slice(0, 15).forEach((n) => console.log(`    - ${n}`));
console.log(`  pegados a un pedazo desconectado (sin ruta posible): ${stranded.length}`);
for (const [component, names] of strandedByComponent) {
  const sample = graph.nodes.find((n) => componentOf[n.id] === component)!;
  console.log(
    `    pedazo de ${sizes[component]} nodos cerca de ${sample.lngLat[1].toFixed(5)}, ${sample.lngLat[0].toFixed(5)}: ${names.slice(0, 4).join("; ")}`,
  );
}
console.log(`  pedazos sueltos sin ningún lugar (bordes del campus, no afectan): ${emptyIslands}`);

if (snapDistances.length > 0) {
  const sorted = [...snapDistances].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))].toFixed(0);
  console.log(
    `\nDistancia lugar → pasillo más cercano (tramo recto fuera de los pasillos): mediana ${at(0.5)} m, 90 % bajo ${at(0.9)} m, máx. ${at(1)} m`,
  );
}

process.exit(stranded.length > 0 ? 1 : 0);
