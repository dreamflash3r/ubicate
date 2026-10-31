/**
 * Genera data/walkways/<CAMPUS>.json a partir de los vectores del propio mapa base
 * (self-host-map/ubicate-tiles), así la ruta sigue exactamente las líneas que se ven dibujadas.
 *
 *   npx tsx scripts/extract-walkways.ts SJ
 *
 * Opciones:
 *   --include-parking   incluye pasillos de estacionamientos y accesos vehiculares (por defecto no)
 *   --no-layered        deja fuera puentes y túneles (por defecto se incluyen)
 *
 * Después de generar, revisa con: npx tsx scripts/check-walkways.ts SJ
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { getCampusBoundsFromName } from "../lib/campus/getCampusBounds";
import { createProjection, segmentIntersection, type LngLat } from "../lib/routing/geo";

import { decodeTile, type PropValue } from "./mvt";

type Pt = [number, number];

const args = process.argv.slice(2);
const campus = args.find((a) => !a.startsWith("--")) ?? "SJ";
const includeParking = args.includes("--include-parking");
const skipLayered = args.includes("--no-layered");

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tilesDir = resolve(root, "self-host-map/ubicate-tiles");
const outPath = resolve(root, `data/walkways/${campus}.json`);

// Margen alrededor del campus para no cortar los accesos justo en el borde (~60 m).
const MARGIN_DEG = 0.0006;

function maxZoom(): number {
  if (!existsSync(tilesDir)) {
    throw new Error(`No existe ${tilesDir}. Descomprime self-host-map/ubicate-tiles.zip primero.`);
  }
  const zooms = readdirSync(tilesDir)
    .map(Number)
    .filter((n) => Number.isInteger(n));
  return Math.max(...zooms);
}

const lonToTileX = (lon: number, n: number) => Math.floor(((lon + 180) / 360) * n);
const latToTileY = (lat: number, n: number) =>
  Math.floor(((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * n);

function tilePointToLngLat(px: number, py: number, extent: number, tx: number, ty: number, n: number): Pt {
  const lng = ((tx + px / extent) / n) * 360 - 180;
  const yy = Math.PI * (1 - (2 * (ty + py / extent)) / n);
  const lat = (Math.atan(Math.sinh(yy)) * 180) / Math.PI;
  return [lng, lat];
}

function clipSegment(a: Pt, b: Pt, x0: number, y0: number, x1: number, y1: number): [Pt, Pt] | null {
  let t0 = 0;
  let t1 = 1;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const p = [-dx, dx, -dy, dy];
  const q = [a[0] - x0, x1 - a[0], a[1] - y0, y1 - a[1]];
  for (let k = 0; k < 4; k++) {
    if (p[k] === 0) {
      if (q[k] < 0) return null;
    } else {
      const r = q[k] / p[k];
      if (p[k] < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
  }
  return [
    [a[0] + t0 * dx, a[1] + t0 * dy],
    [a[0] + t1 * dx, a[1] + t1 * dy],
  ];
}

/** Recorta una polilínea a un rectángulo; puede partirla en varios trozos. */
function clipPolyline(points: Pt[], x0: number, y0: number, x1: number, y1: number): Pt[][] {
  const out: Pt[][] = [];
  let cur: Pt[] = [];
  const flush = () => {
    if (cur.length > 1) out.push(cur);
    cur = [];
  };
  for (let i = 1; i < points.length; i++) {
    const clipped = clipSegment(points[i - 1], points[i], x0, y0, x1, y1);
    if (!clipped) {
      flush();
      continue;
    }
    const [ca, cb] = clipped;
    const last = cur[cur.length - 1];
    if (!last || Math.abs(last[0] - ca[0]) > 1e-12 || Math.abs(last[1] - ca[1]) > 1e-12) {
      flush();
      cur = [ca];
    }
    cur.push(cb);
  }
  flush();
  return out;
}

function isWalkable(props: Record<string, PropValue>): boolean {
  if (props.foot === "no") return false;
  if (skipLayered && props.brunnel) return false;

  const cls = props.class;
  const sub = props.subclass;
  const service = props.service;

  // Veredas, escaleras, ciclovías y plazas. Los andenes de buses no son parte del campus.
  if (cls === "path") return sub !== "platform";

  // Calles internas y pasajes. Los pasillos de estacionamiento y accesos vehiculares quedan fuera
  // salvo que se pida: mezclan autos con personas y llenan el grafo de atajos poco naturales.
  if (cls === "minor" || cls === "service") {
    if (!includeParking && (service === "parking_aisle" || service === "driveway")) return false;
    return true;
  }

  // primary / secondary / tertiary / busway / transit: vías vehiculares. Se cruzan por los pasos
  // peatonales, que sí vienen como class "path".
  return false;
}

interface OutLine {
  coordinates: Pt[];
  props: Record<string, PropValue>;
}

function main() {
  const z = maxZoom();
  const n = 2 ** z;
  const [w0, s0, e0, n0] = getCampusBoundsFromName(campus);
  const west = w0 - MARGIN_DEG;
  const south = s0 - MARGIN_DEG;
  const east = e0 + MARGIN_DEG;
  const north = n0 + MARGIN_DEG;

  const lines: OutLine[] = [];
  const skipped = new Map<string, number>();
  let tilesRead = 0;

  for (let tx = lonToTileX(west, n); tx <= lonToTileX(east, n); tx++) {
    for (let ty = latToTileY(north, n); ty <= latToTileY(south, n); ty++) {
      const file = resolve(tilesDir, `${z}/${tx}/${ty}.pbf`);
      if (!existsSync(file)) continue;
      tilesRead++;

      const layer = decodeTile(readFileSync(file), ["transportation"]).get("transportation");
      if (!layer) continue;

      for (const feature of layer.features) {
        if (feature.type !== 2) continue;
        if (!isWalkable(feature.properties)) {
          const key = `${feature.properties.class}${feature.properties.service ? `/${feature.properties.service}` : ""}${feature.properties.foot === "no" ? " (foot=no)" : ""}`;
          skipped.set(key, (skipped.get(key) ?? 0) + 1);
          continue;
        }

        for (const line of feature.lines) {
          // 1) al área propia del tile (sin su buffer, que duplica lo que trae el tile vecino),
          // 2) a los límites del campus.
          for (const inTile of clipPolyline(line, 0, 0, layer.extent, layer.extent)) {
            const lngLat = inTile.map(([px, py]) => tilePointToLngLat(px, py, layer.extent, tx, ty, n));
            for (const piece of clipPolyline(lngLat, west, south, east, north)) {
              lines.push({ coordinates: piece, props: feature.properties });
            }
          }
        }
      }
    }
  }

  if (tilesRead === 0) throw new Error(`No encontré tiles para ${campus} en z${z}.`);

  // Puentes y túneles pasan por encima/debajo de otras líneas y el grafo ya no los une donde se cruzan
  // (solo por sus extremos). Se informa cuántos cruces hay a modo de contexto.
  const proj = createProjection((west + east) / 2, (south + north) / 2);
  const layered = lines.filter((l) => l.props.brunnel);
  const ground = lines.filter((l) => !l.props.brunnel);
  const suspicious: string[] = [];
  for (const a of layered) {
    const A = a.coordinates.map((p) => proj.toXY(p as LngLat));
    for (const b of ground) {
      const B = b.coordinates.map((p) => proj.toXY(p as LngLat));
      for (let i = 1; i < A.length; i++) {
        for (let j = 1; j < B.length; j++) {
          if (segmentIntersection(A[i - 1], A[i], B[j - 1], B[j])) {
            suspicious.push(
              `${a.props.brunnel} cruza ${b.props.class} cerca de ${a.coordinates[i][1].toFixed(5)}, ${a.coordinates[i][0].toFixed(5)}`,
            );
          }
        }
      }
    }
  }

  const round = (v: number) => Math.round(v * 1e7) / 1e7;
  const features = lines.map((l) => {
    const properties: Record<string, PropValue> = { class: l.props.class };
    if (l.props.subclass) properties.subclass = l.props.subclass;
    if (l.props.brunnel) {
      properties.brunnel = l.props.brunnel;
      // Nivel del puente/túnel (OSM `layer`): el grafo no une por cruce lo que está a distinto nivel.
      const layerValue = Number(l.props.layer);
      properties.layer =
        Number.isFinite(layerValue) && layerValue !== 0 ? layerValue : l.props.brunnel === "tunnel" ? -1 : 1;
    }
    return JSON.stringify({
      type: "Feature",
      properties,
      geometry: { type: "LineString", coordinates: l.coordinates.map(([lng, lat]) => [round(lng), round(lat)]) },
    });
  });
  writeFileSync(outPath, `{\n"type": "FeatureCollection",\n"features": [\n${features.join(",\n")}\n]\n}\n`);

  const bySub = new Map<string, number>();
  for (const l of lines) {
    const key = `${l.props.class}${l.props.subclass ? `/${l.props.subclass}` : ""}`;
    bySub.set(key, (bySub.get(key) ?? 0) + 1);
  }

  console.log(`Campus ${campus}: tiles z${z} leídos: ${tilesRead}`);
  console.log(`Escribí ${lines.length} líneas en ${outPath}`);
  [...bySub.entries()].sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(`  ${String(v).padStart(4)}  ${k}`));
  console.log(`Descartadas (no peatonales o foot=no):`);
  [...skipped.entries()]
    .sort((a, b) => b[1] - a[1])
    .forEach(([k, v]) => console.log(`  ${String(v).padStart(4)}  ${k}`));
  if (suspicious.length > 0) {
    console.log(
      `\n${suspicious.length} cruce(s) de puente/túnel con otras líneas (no se unen por ahí, solo por sus extremos).`,
    );
  }
}

main();
