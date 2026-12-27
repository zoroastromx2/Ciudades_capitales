import { OFFSET_INSIGNIA_Y, RADIO_PUNTO_INSIGNIA } from "./etiquetas";

export interface IndiceEdificios {
  cajas: Float32Array;
  celda: number;
  celdas: Map<string, number[]>;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface LimitesTerreno {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export function construirIndiceEdificios(
  cajas: Float32Array,
  celda = 100,
): IndiceEdificios | null {
  if (!Number.isFinite(celda) || celda <= 0 || cajas.length < 6) return null;
  const celdas = new Map<string, number[]>();
  const cantidad = Math.floor(cajas.length / 6);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < cantidad; i++) {
    const k = i * 6;
    if (cajas[k] < minX) minX = cajas[k];
    if (cajas[k + 1] < minY) minY = cajas[k + 1];
    if (cajas[k + 3] > maxX) maxX = cajas[k + 3];
    if (cajas[k + 4] > maxY) maxY = cajas[k + 4];
    const cx0 = Math.floor(cajas[k] / celda);
    const cx1 = Math.floor(cajas[k + 3] / celda);
    const cy0 = Math.floor(cajas[k + 1] / celda);
    const cy1 = Math.floor(cajas[k + 4] / celda);
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cy = cy0; cy <= cy1; cy++) {
        const clave = `${cx},${cy}`;
        const lista = celdas.get(clave);
        if (lista) lista.push(i);
        else celdas.set(clave, [i]);
      }
    }
  }
  return { cajas, celda, celdas, minX, minY, maxX, maxY };
}

export function rayoIntersecaCaja(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
): number | null {
  let tmin = 0;
  let tmax = Infinity;
  const ejes: [number, number, number, number][] = [
    [ox, dx, minX, maxX],
    [oy, dy, minY, maxY],
    [oz, dz, minZ, maxZ],
  ];
  for (const [o, d, min, max] of ejes) {
    if (Math.abs(d) < 1e-12) {
      if (o < min || o > max) return null;
      continue;
    }
    let t1 = (min - o) / d;
    let t2 = (max - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    if (t1 > tmin) tmin = t1;
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  return tmax >= 0 ? tmin : null;
}

export function recorrerCeldasSegmento(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  celda: number,
  visitar: (cx: number, cy: number) => void,
): void {
  let cx = Math.floor(x0 / celda);
  let cy = Math.floor(y0 / celda);
  const ex = Math.floor(x1 / celda);
  const ey = Math.floor(y1 / celda);
  visitar(cx, cy);
  if (cx === ex && cy === ey) return;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const sx = dx > 0 ? 1 : dx < 0 ? -1 : 0;
  const sy = dy > 0 ? 1 : dy < 0 ? -1 : 0;
  const tDeltaX = dx !== 0 ? Math.abs(celda / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(celda / dy) : Infinity;
  let tMaxX =
    dx !== 0 ? ((dx > 0 ? cx + 1 : cx) * celda - x0) / dx : Infinity;
  let tMaxY =
    dy !== 0 ? ((dy > 0 ? cy + 1 : cy) * celda - y0) / dy : Infinity;
  let pasos = Math.abs(ex - cx) + Math.abs(ey - cy) + 4;
  while ((cx !== ex || cy !== ey) && pasos-- > 0) {
    if (tMaxX < tMaxY) {
      cx += sx;
      tMaxX += tDeltaX;
    } else if (tMaxY < tMaxX) {
      cy += sy;
      tMaxY += tDeltaY;
    } else {
      // Cruce exacto de esquina: considerar las celdas laterales antes de avanzar.
      if (sx) visitar(cx + sx, cy);
      if (sy) visitar(cx, cy + sy);
      cx += sx;
      cy += sy;
      tMaxX += tDeltaX;
      tMaxY += tDeltaY;
    }
    visitar(cx, cy);
  }
}

export function edificioDelante(
  indice: IndiceEdificios,
  origen: readonly [number, number, number],
  direccion: readonly [number, number, number],
  tEtiqueta: number,
  margen = 0.5,
): boolean {
  if (!(tEtiqueta > margen)) return false;
  const [ox, oy, oz] = origen;
  const [dx, dy, dz] = direccion;
  let bloqueado = false;
  const visitar = (cx: number, cy: number) => {
    if (bloqueado) return;
    const lista = indice.celdas.get(`${cx},${cy}`);
    if (!lista) return;
    const cajas = indice.cajas;
    for (const i of lista) {
      const k = i * 6;
      const t = rayoIntersecaCaja(
        ox,
        oy,
        oz,
        dx,
        dy,
        dz,
        cajas[k],
        cajas[k + 1],
        cajas[k + 2],
        cajas[k + 3],
        cajas[k + 4],
        cajas[k + 5],
      );
      if (t !== null && t < tEtiqueta - margen) {
        bloqueado = true;
        return;
      }
    }
  };
  if (!Number.isFinite(tEtiqueta)) {
    visitar(Math.floor(ox / indice.celda), Math.floor(oy / indice.celda));
  } else {
    recorrerCeldasSegmento(ox, oy, ox + dx * tEtiqueta, oy + dy * tEtiqueta, indice.celda, visitar);
  }
  return bloqueado;
}

export function terrenoOcluye(
  origen: readonly [number, number, number],
  direccion: readonly [number, number, number],
  tEtiqueta: number,
  elevacionLocal: (x: number, y: number) => number,
): boolean {
  if (!(tEtiqueta > 0)) return false;
  const pasos = Math.max(12, Math.min(128, Math.ceil(tEtiqueta / 20)));
  const [ox, oy, oz] = origen;
  const [dx, dy, dz] = direccion;
  for (let i = 1; i < pasos; i++) {
    const t = (tEtiqueta * i) / pasos;
    const x = ox + dx * t;
    const y = oy + dy * t;
    const z = oz + dz * t;
    const h = elevacionLocal(x, y);
    if (Number.isFinite(h) && z < h - 0.05) return true;
  }
  return false;
}

export function recorrerMuestrasCajaEtiqueta(
  x: number,
  y: number,
  ancho: number,
  alto: number,
  rotacion: number,
  visitar: (sx: number, sy: number) => boolean,
): boolean {
  if (ancho <= 0 || alto <= 0) return visitar(x, y);
  const columnas = Math.max(3, Math.min(5, Math.ceil(ancho / 25)));
  const filas = 3;
  const rad = (rotacion * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  for (let fila = 0; fila < filas; fila++) {
    const v = -alto * (fila / (filas - 1));
    for (let col = 0; col < columnas; col++) {
      const u = (ancho * col) / (columnas - 1);
      if (visitar(x + u * cos - v * sin, y + u * sin + v * cos)) return true;
    }
  }
  return false;
}

export function muestrearCajaEtiqueta(
  x: number,
  y: number,
  ancho: number,
  alto: number,
  rotacion: number,
): [number, number][] {
  const muestras: [number, number][] = [];
  recorrerMuestrasCajaEtiqueta(x, y, ancho, alto, rotacion, (sx, sy) => {
    muestras.push([sx, sy]);
    return false;
  });
  return muestras;
}

export function recorrerMuestrasInsignia(
  x: number,
  y: number,
  ancho: number,
  alto: number,
  visitar: (sx: number, sy: number) => boolean,
): boolean {
  const columnas = Math.max(3, Math.min(5, Math.ceil(ancho / 25)));
  const filas = 4;
  const minX = x - ancho / 2;
  const maxX = x + ancho / 2;
  const minY = y - alto - OFFSET_INSIGNIA_Y;
  const maxY = y + RADIO_PUNTO_INSIGNIA;
  for (let fila = 0; fila < filas; fila++) {
    const py = minY + ((maxY - minY) * fila) / (filas - 1);
    for (let col = 0; col < columnas; col++) {
      const px = minX + ((maxX - minX) * col) / (columnas - 1);
      if (visitar(px, py)) return true;
    }
  }
  return false;
}

export function muestrearInsignia(
  x: number,
  y: number,
  ancho: number,
  alto: number,
): [number, number][] {
  const muestras: [number, number][] = [];
  recorrerMuestrasInsignia(x, y, ancho, alto, (sx, sy) => {
    muestras.push([sx, sy]);
    return false;
  });
  return muestras;
}

function tramoRayoEnIndice(
  indice: IndiceEdificios,
  origen: readonly [number, number, number],
  direccion: readonly [number, number, number],
): [number, number] | null {
  const { minX, minY, maxX, maxY } = indice;
  const [ox, oy] = origen;
  const [dx, dy] = direccion;
  let t0 = 0;
  let t1 = Infinity;
  const ejes: [number, number, number, number][] = [
    [ox, dx, minX, maxX],
    [oy, dy, minY, maxY],
  ];
  for (const [o, d, min, max] of ejes) {
    if (Math.abs(d) < 1e-12) {
      if (o < min || o > max) return null;
      continue;
    }
    let a = (min - o) / d;
    let b = (max - o) / d;
    if (a > b) [a, b] = [b, a];
    if (a > t0) t0 = a;
    if (b < t1) t1 = b;
    if (t0 > t1) return null;
  }
  if (!(t1 > 0)) return null;
  const inicio = Math.max(0, t0);
  if (inicio >= t1) return null;
  return [inicio, t1];
}

export function edificioEnRayo(
  indice: IndiceEdificios,
  origen: readonly [number, number, number],
  direccion: readonly [number, number, number],
): boolean {
  const tramo = tramoRayoEnIndice(indice, origen, direccion);
  if (!tramo) return false;
  const [inicio, fin] = tramo;
  const [ox, oy, oz] = origen;
  const [dx, dy, dz] = direccion;
  const origenCorte: [number, number, number] = [
    ox + dx * inicio,
    oy + dy * inicio,
    oz + dz * inicio,
  ];
  return edificioDelante(indice, origenCorte, direccion, fin - inicio, 0.01);
}

export function edificioMasCercano(
  indice: IndiceEdificios,
  origen: readonly [number, number, number],
  direccion: readonly [number, number, number],
): number | null {
  const tramo = tramoRayoEnIndice(indice, origen, direccion);
  if (!tramo) return null;
  const [inicio, fin] = tramo;
  const [ox, oy, oz] = origen;
  const [dx, dy, dz] = direccion;
  const cajas = indice.cajas;
  let mejor: number | null = null;
  let mejorT = Infinity;
  const visitar = (cx: number, cy: number) => {
    const lista = indice.celdas.get(`${cx},${cy}`);
    if (!lista) return;
    for (const i of lista) {
      const k = i * 6;
      const t = rayoIntersecaCaja(
        ox,
        oy,
        oz,
        dx,
        dy,
        dz,
        cajas[k],
        cajas[k + 1],
        cajas[k + 2],
        cajas[k + 3],
        cajas[k + 4],
        cajas[k + 5],
      );
      if (t !== null && t < mejorT) {
        mejor = i;
        mejorT = t;
      }
    }
  };
  if (!Number.isFinite(fin)) {
    visitar(Math.floor(ox / indice.celda), Math.floor(oy / indice.celda));
  } else {
    recorrerCeldasSegmento(
      ox + dx * inicio,
      oy + dy * inicio,
      ox + dx * fin,
      oy + dy * fin,
      indice.celda,
      visitar,
    );
  }
  return mejor;
}

export function rayoAlcanzaTerreno(
  origen: readonly [number, number, number],
  direccion: readonly [number, number, number],
  elevacionLocal: (x: number, y: number) => number,
  limites: LimitesTerreno,
): boolean {
  const [ox, oy, oz] = origen;
  const [dx, dy, dz] = direccion;
  let t0 = 0;
  let t1 = Infinity;
  const ejes2d: [number, number, number, number][] = [
    [ox, dx, limites.minX, limites.maxX],
    [oy, dy, limites.minY, limites.maxY],
  ];
  for (const [o, d, min, max] of ejes2d) {
    if (Math.abs(d) < 1e-12) {
      if (o < min || o > max) return false;
      continue;
    }
    let a = (min - o) / d;
    let b = (max - o) / d;
    if (a > b) [a, b] = [b, a];
    if (a > t0) t0 = a;
    if (b < t1) t1 = b;
    if (t0 > t1) return false;
  }
  if (!(t1 > 0)) return false;
  const inicio = Math.max(0, t0);
  if (inicio >= t1) return false;
  const z0 = oz + dz * inicio;
  const z1 = oz + dz * t1;
  if (Math.min(z0, z1) > limites.maxZ + 0.01) return false;
  if (Math.max(z0, z1) < limites.minZ - 0.01) return true;
  if (z0 > limites.maxZ && z1 < limites.minZ) return true;
  const pasos = Math.max(12, Math.min(96, Math.ceil((t1 - inicio) / 30)));
  for (let i = 0; i <= pasos; i++) {
    const t = inicio + ((t1 - inicio) * i) / pasos;
    const x = ox + dx * t;
    const y = oy + dy * t;
    const z = oz + dz * t;
    const h = elevacionLocal(x, y);
    if (Number.isFinite(h) && z <= h + 0.01) return true;
  }
  return false;
}
