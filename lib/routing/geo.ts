// Geometría plana local para el ruteo. Un campus mide ~1 km, así que una proyección equirectangular
// centrada en el campus es exacta a mucho menos de 1 % y evita depender de turf en el camino caliente.

export type LngLat = [number, number];
export type XY = [number, number];

const EARTH_RADIUS_M = 6_371_008.8;
const DEG = Math.PI / 180;

export interface Projection {
  toXY: (p: LngLat) => XY;
  toLngLat: (p: XY) => LngLat;
}

/** Proyección a metros alrededor de (refLng, refLat). */
export function createProjection(refLng: number, refLat: number): Projection {
  const kx = EARTH_RADIUS_M * DEG * Math.cos(refLat * DEG);
  const ky = EARTH_RADIUS_M * DEG;
  return {
    toXY: ([lng, lat]) => [(lng - refLng) * kx, (lat - refLat) * ky],
    toLngLat: ([x, y]) => [refLng + x / kx, refLat + y / ky],
  };
}

export function distance(a: XY, b: XY): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export interface SegmentProjection {
  /** Posición a lo largo del segmento, 0 = a, 1 = b. */
  t: number;
  point: XY;
  distance: number;
}

/** Punto más cercano a `p` dentro del segmento a→b. */
export function projectOnSegment(p: XY, a: XY, b: XY): SegmentProjection {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const point: XY = [a[0] + t * dx, a[1] + t * dy];
  return { t, point, distance: distance(p, point) };
}

export interface SegmentIntersection {
  t: number;
  u: number;
  point: XY;
}

/**
 * Cruce propio entre a→b y c→d: solo si cae en el interior de AMBOS segmentos. Los extremos que tocan
 * otro segmento (uniones en T) los resuelve el constructor del grafo con tolerancia, no esta función.
 */
export function segmentIntersection(a: XY, b: XY, c: XY, d: XY): SegmentIntersection | null {
  const rx = b[0] - a[0];
  const ry = b[1] - a[1];
  const sx = d[0] - c[0];
  const sy = d[1] - c[1];
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) < 1e-12) return null; // paralelos o colineales

  const qpx = c[0] - a[0];
  const qpy = c[1] - a[1];
  const t = (qpx * sy - qpy * sx) / denom;
  const u = (qpx * ry - qpy * rx) / denom;
  if (t <= 0 || t >= 1 || u <= 0 || u >= 1) return null;

  return { t, u, point: [a[0] + t * rx, a[1] + t * ry] };
}

/** Puntos cada ~`stepM` metros a lo largo de un anillo (incluye los vértices). */
export function sampleRing(ring: XY[], stepM: number): XY[] {
  const out: XY[] = [];
  for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i];
    const b = ring[i + 1];
    const len = distance(a, b);
    const parts = Math.max(1, Math.ceil(len / stepM));
    for (let k = 0; k < parts; k++) {
      const t = k / parts;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  if (ring.length > 0) out.push(ring[ring.length - 1]);
  return out;
}
