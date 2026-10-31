// Decodificador mínimo de Mapbox Vector Tiles (solo líneas). Existe para que los scripts no dependan de
// `pbf` / `@mapbox/vector-tile`: en este repo solo llegan como dependencias indirectas de maplibre-gl, y
// pnpm no las expone en la raíz.

import { gunzipSync } from "node:zlib";

export type PropValue = string | number | boolean;

export interface MvtFeature {
  /** 1 = punto, 2 = línea, 3 = polígono. Solo las líneas traen geometría decodificada. */
  type: number;
  properties: Record<string, PropValue>;
  /** Coordenadas en unidades del tile (0..extent), de arriba-izquierda a abajo-derecha. */
  lines: Array<Array<[number, number]>>;
}

export interface MvtLayer {
  name: string;
  extent: number;
  features: MvtFeature[];
}

class Reader {
  pos = 0;
  constructor(
    readonly buf: Uint8Array,
    readonly end = buf.length,
  ) {}

  varint(): number {
    let result = 0;
    let mul = 1;
    for (;;) {
      const b = this.buf[this.pos++];
      result += (b & 0x7f) * mul;
      if (b < 0x80) return result;
      mul *= 128;
    }
  }

  varintBig(): bigint {
    let result = 0n;
    let shift = 0n;
    for (;;) {
      const b = this.buf[this.pos++];
      result |= BigInt(b & 0x7f) << shift;
      if (b < 0x80) return result;
      shift += 7n;
    }
  }

  bytes(): Uint8Array {
    const len = this.varint();
    const out = this.buf.subarray(this.pos, this.pos + len);
    this.pos += len;
    return out;
  }

  skip(wireType: number): void {
    if (wireType === 0) this.varint();
    else if (wireType === 1) this.pos += 8;
    else if (wireType === 2) this.bytes();
    else if (wireType === 5) this.pos += 4;
    else throw new Error(`Wire type no soportado: ${wireType}`);
  }
}

const utf8 = new TextDecoder();

function readValue(buf: Uint8Array): PropValue {
  const r = new Reader(buf);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let value: PropValue = "";
  while (r.pos < r.end) {
    const tag = r.varint();
    const field = tag >> 3;
    const wire = tag & 7;
    if (field === 1) value = utf8.decode(r.bytes());
    else if (field === 2) {
      value = view.getFloat32(r.pos, true);
      r.pos += 4;
    } else if (field === 3) {
      value = view.getFloat64(r.pos, true);
      r.pos += 8;
    } else if (field === 4) value = Number(BigInt.asIntN(64, r.varintBig()));
    else if (field === 5) value = Number(r.varintBig());
    else if (field === 6) {
      const n = r.varintBig();
      value = Number((n >> 1n) ^ -(n & 1n));
    } else if (field === 7) value = r.varint() !== 0;
    else r.skip(wire);
  }
  return value;
}

// Campos repetidos de enteros: pueden venir empaquetados (wire 2) o suelto (wire 0).
function readRepeatedInts(r: Reader, wire: number, into: number[]): void {
  if (wire === 2) {
    const sub = new Reader(r.bytes());
    while (sub.pos < sub.end) into.push(sub.varint());
  } else {
    into.push(r.varint());
  }
}

const zigzag = (n: number) => (n >> 1) ^ -(n & 1);

function decodeLines(geometry: number[]): Array<Array<[number, number]>> {
  const lines: Array<Array<[number, number]>> = [];
  let current: Array<[number, number]> | null = null;
  let x = 0;
  let y = 0;
  for (let i = 0; i < geometry.length;) {
    const cmd = geometry[i++];
    const id = cmd & 7;
    const count = cmd >> 3;
    for (let k = 0; k < count; k++) {
      if (id === 1 || id === 2) {
        x += zigzag(geometry[i++]);
        y += zigzag(geometry[i++]);
        if (id === 1) {
          current = [[x, y]];
          lines.push(current);
        } else {
          current?.push([x, y]);
        }
      }
      // id === 7 (ClosePath) no aplica a líneas.
    }
  }
  return lines;
}

function readFeature(buf: Uint8Array, keys: string[], values: PropValue[]): MvtFeature {
  const r = new Reader(buf);
  const tags: number[] = [];
  const geometry: number[] = [];
  let type = 0;
  while (r.pos < r.end) {
    const tag = r.varint();
    const field = tag >> 3;
    const wire = tag & 7;
    if (field === 2) readRepeatedInts(r, wire, tags);
    else if (field === 3) type = r.varint();
    else if (field === 4) readRepeatedInts(r, wire, geometry);
    else r.skip(wire);
  }
  const properties: Record<string, PropValue> = {};
  for (let i = 0; i + 1 < tags.length; i += 2) properties[keys[tags[i]]] = values[tags[i + 1]];
  return { type, properties, lines: type === 2 ? decodeLines(geometry) : [] };
}

/** Decodifica un tile (con o sin gzip). Solo materializa las capas pedidas en `only`. */
export function decodeTile(input: Uint8Array, only: string[]): Map<string, MvtLayer> {
  const data = input[0] === 0x1f && input[1] === 0x8b ? gunzipSync(input) : input;
  const layers = new Map<string, MvtLayer>();
  const r = new Reader(data);

  while (r.pos < r.end) {
    const tag = r.varint();
    if (tag >> 3 !== 3 || (tag & 7) !== 2) {
      r.skip(tag & 7);
      continue;
    }
    const layerBuf = r.bytes();
    const lr = new Reader(layerBuf);
    let name = "";
    let extent = 4096;
    const keys: string[] = [];
    const values: PropValue[] = [];
    const featureBufs: Uint8Array[] = [];

    while (lr.pos < lr.end) {
      const t = lr.varint();
      const field = t >> 3;
      const wire = t & 7;
      if (field === 1) name = utf8.decode(lr.bytes());
      else if (field === 2) featureBufs.push(lr.bytes());
      else if (field === 3) keys.push(utf8.decode(lr.bytes()));
      else if (field === 4) values.push(readValue(lr.bytes()));
      else if (field === 5) extent = lr.varint();
      else lr.skip(wire);
    }

    if (only.includes(name)) {
      layers.set(name, { name, extent, features: featureBufs.map((b) => readFeature(b, keys, values)) });
    }
  }

  return layers;
}
