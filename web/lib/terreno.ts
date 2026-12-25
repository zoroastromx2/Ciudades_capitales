import { aMetrosLocales, lonLatAMercator, metrosAMercator, type LonLat } from "./mercator";
import type { TerrenoDem } from "./tipos";

export const FACTOR_RELIEVE_MIN = 0;
export const FACTOR_RELIEVE_MAX = 2;
export const FACTOR_RELIEVE_DEFECTO = 1;

export function limitarFactorRelieve(valor: number): number {
  if (!Number.isFinite(valor)) return FACTOR_RELIEVE_DEFECTO;
  return Math.min(FACTOR_RELIEVE_MAX, Math.max(FACTOR_RELIEVE_MIN, valor));
}

export function muestrearElevacion(terreno: TerrenoDem, lon: number, lat: number): number {
  const { ancho, alto, elevaciones: e } = terreno;
  const [[latMin, lonMin], [latMax, lonMax]] = terreno.bounds;
  const col = ancho > 1 ? ((lon - lonMin) / (lonMax - lonMin)) * (ancho - 1) : 0;
  const fila = alto > 1 ? ((latMax - lat) / (latMax - latMin)) * (alto - 1) : 0;
  const c = Math.min(ancho - 1, Math.max(0, col));
  const f = Math.min(alto - 1, Math.max(0, fila));
  const c0 = Math.floor(c);
  const f0 = Math.floor(f);
  const c1 = Math.min(ancho - 1, c0 + 1);
  const f1 = Math.min(alto - 1, f0 + 1);
  const u = c - c0;
  const v = f - f0;
  const v00 = e[f0 * ancho + c0];
  const v01 = e[f0 * ancho + c1];
  const v10 = e[f1 * ancho + c0];
  const v11 = e[f1 * ancho + c1];
  // Misma diagonal (b-c) que la malla de construirTerreno: u+v <= 1 usa (a,b,c), si no (b,d,c).
  if (u + v <= 1) {
    return v00 + u * (v01 - v00) + v * (v10 - v00);
  }
  return (1 - v) * v01 + (u + v - 1) * v11 + (1 - u) * v10;
}

export interface DatosTerreno {
  positions: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
  origenMercator: [number, number];
  escalaMercator: number;
}

export function construirTerreno(terreno: TerrenoDem, origen: LonLat): DatosTerreno {
  const { ancho, alto, elevaciones, elevacionBase } = terreno;
  const [[latMin, lonMin], [latMax, lonMax]] = terreno.bounds;
  const pasoCol = ancho > 1 ? 1 / (ancho - 1) : 0;
  const pasoFila = alto > 1 ? 1 / (alto - 1) : 0;
  const positions = new Float32Array(ancho * alto * 3);
  const uvs = new Float32Array(ancho * alto * 2);

  for (let fila = 0; fila < alto; fila++) {
    const lat = latMax - fila * pasoFila * (latMax - latMin);
    for (let col = 0; col < ancho; col++) {
      const lon = lonMin + col * pasoCol * (lonMax - lonMin);
      const [x, y] = aMetrosLocales(lon, lat, origen);
      const i = fila * ancho + col;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = elevaciones[i] - elevacionBase;
      uvs[i * 2] = col * pasoCol;
      uvs[i * 2 + 1] = 1 - fila * pasoFila;
    }
  }

  const indices = new Uint32Array(Math.max(0, ancho - 1) * Math.max(0, alto - 1) * 6);
  let k = 0;
  for (let fila = 0; fila < alto - 1; fila++) {
    for (let col = 0; col < ancho - 1; col++) {
      const a = fila * ancho + col;
      const b = a + 1;
      const c = a + ancho;
      const d = c + 1;
      indices[k++] = a;
      indices[k++] = b;
      indices[k++] = c;
      indices[k++] = b;
      indices[k++] = d;
      indices[k++] = c;
    }
  }

  const [ox, oy] = lonLatAMercator(origen[0], origen[1]);
  return {
    positions,
    uvs,
    indices,
    origenMercator: [ox, oy],
    escalaMercator: metrosAMercator(origen[1]),
  };
}
