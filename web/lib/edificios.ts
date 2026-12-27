import { Color, ShapeUtils, Vector2 } from "three";
import {
  aMetrosLocales,
  EXAGERACION_DEFECTO,
  limitarExageracion,
  lonLatAMercator,
  metrosAMercator,
  metrosLocalesALonLat,
  type LonLat,
} from "./mercator";
import type { Feature, FeaturePoligono, Posicion } from "./tipos";

export const ALTURA_PISO_M = 3;
export const PROFUNDIDAD_CIMENTACION_M = 1.5;
export const MARGEN_APOYO_M = 0.1;

export type EpocaEdificios = "colonial" | "tradicional" | "moderno" | "contemporaneo";

export interface EstiloEpoca {
  minPisos: number;
  maxPisos: number;
  maxLotes: number;
  divisorLotes: number;
  colores: string[];
  coloresTejado: string[];
  probTejadoDosAguas: number;
}

export const ESTILOS_EPOCA: Record<EpocaEdificios, EstiloEpoca> = {
  colonial: {
    minPisos: 1,
    maxPisos: 2,
    maxLotes: 2,
    divisorLotes: 1800,
    colores: ["#e4d5b8", "#d9c19b", "#cfa987", "#eadcc3", "#d5b38d"],
    coloresTejado: ["#9b4f36", "#8e4630", "#a65b3d"],
    probTejadoDosAguas: 0.75,
  },
  tradicional: {
    minPisos: 1,
    maxPisos: 4,
    maxLotes: 2,
    divisorLotes: 2100,
    colores: ["#e5d4b6", "#d7a981", "#cf9478", "#d8be9f", "#e8dfce", "#b79f8b"],
    coloresTejado: ["#9c563c", "#8a4a35", "#7d6b5d"],
    probTejadoDosAguas: 0.4,
  },
  moderno: {
    minPisos: 2,
    maxPisos: 6,
    maxLotes: 3,
    divisorLotes: 1900,
    colores: ["#d2c8b6", "#bcb3a5", "#cbb290", "#aab4ae", "#d9cdb8"],
    coloresTejado: ["#857b6f", "#756c63", "#9a8f80"],
    probTejadoDosAguas: 0.08,
  },
  contemporaneo: {
    minPisos: 2,
    maxPisos: 8,
    maxLotes: 3,
    divisorLotes: 1700,
    colores: ["#ccc6bd", "#dad2c4", "#b6aa9c", "#bb927a", "#9fa9a8", "#c9b9a6"],
    coloresTejado: ["#7f7b76", "#6f6d6a", "#958b80"],
    probTejadoDosAguas: 0,
  },
};

export function obtenerEpoca(anio: string | number): EpocaEdificios {
  const valor = typeof anio === "number" ? anio : Number.parseInt(anio, 10);
  if (!Number.isFinite(valor) || valor < 1900) return "colonial";
  if (valor < 1960) return "tradicional";
  if (valor < 1980) return "moderno";
  return "contemporaneo";
}

export interface OpcionesEdificios {
  origen: LonLat;
  exageracion: number;
  anio: string | number;
  elevacionBase?: (lon: number, lat: number) => number;
}

export interface InfoEdificio {
  indice: number;
  epoca: EpocaEdificios;
  pisos: number;
  alturaParedes: number;
  alturaVisual: number;
  areaHuellaM2: number;
  techoDosAguas: boolean;
  semilla: number;
}

export interface DatosEdificios {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  fachadas: Float32Array;
  cajas: Float32Array;
  edificios: InfoEdificio[];
  cantidadManzanas: number;
  cantidadEdificios: number;
  cantidadTriangulos: number;
  alturaMin: number;
  alturaMax: number;
  alturaPiso: number;
  origenMercator: [number, number];
  escalaMercator: number;
  epoca: EpocaEdificios;
}

export function esFeaturePoligono(feature: Feature): feature is FeaturePoligono {
  return feature.geometry.type === "Polygon" || feature.geometry.type === "MultiPolygon";
}

export function poligonosDeFeature(feature: Feature): Posicion[][][] {
  if (feature.geometry.type === "Polygon") {
    return [feature.geometry.coordinates as Posicion[][]];
  }
  if (feature.geometry.type === "MultiPolygon") {
    return feature.geometry.coordinates as Posicion[][][];
  }
  return [];
}

export function anilloAbierto(anillo: Posicion[]): Posicion[] {
  const puntos = anillo.map((p) => [p[0], p[1]] as Posicion);
  if (puntos.length > 1) {
    const primero = puntos[0];
    const ultimo = puntos[puntos.length - 1];
    if (primero[0] === ultimo[0] && primero[1] === ultimo[1]) puntos.pop();
  }
  return puntos;
}

type PuntoLocal = [number, number];
type Punto3 = [number, number, number];

interface Lote {
  anillo: PuntoLocal[];
  rect?: {
    u0: number;
    u1: number;
    v0: number;
    v1: number;
    ux: number;
    uy: number;
    vx: number;
    vy: number;
  };
}

interface PoligonoLocal {
  exterior: PuntoLocal[];
  huecos: PuntoLocal[][];
  dobleArea: number;
  centroide: PuntoLocal;
}

function dobleAreaPuntos(puntos: PuntoLocal[]): number {
  let suma = 0;
  for (let i = 0; i < puntos.length; i++) {
    const [x1, y1] = puntos[i];
    const [x2, y2] = puntos[(i + 1) % puntos.length];
    suma += x1 * y2 - x2 * y1;
  }
  return suma;
}

function centroidePuntos(puntos: PuntoLocal[], dobleArea: number): PuntoLocal {
  if (Math.abs(dobleArea) < 1e-9) {
    let sx = 0;
    let sy = 0;
    for (const [x, y] of puntos) {
      sx += x;
      sy += y;
    }
    return puntos.length ? [sx / puntos.length, sy / puntos.length] : [0, 0];
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < puntos.length; i++) {
    const [x1, y1] = puntos[i];
    const [x2, y2] = puntos[(i + 1) % puntos.length];
    const cruce = x1 * y2 - x2 * y1;
    cx += (x1 + x2) * cruce;
    cy += (y1 + y2) * cruce;
  }
  return [cx / (3 * dobleArea), cy / (3 * dobleArea)];
}

function limpiarAnilloLocal(puntos: PuntoLocal[]): PuntoLocal[] {
  const salida: PuntoLocal[] = [];
  for (const p of puntos) {
    const ultimo = salida[salida.length - 1];
    if (!ultimo || Math.hypot(p[0] - ultimo[0], p[1] - ultimo[1]) > 1e-4) salida.push(p);
  }
  if (salida.length > 1) {
    const primero = salida[0];
    const ultimo = salida[salida.length - 1];
    if (Math.hypot(primero[0] - ultimo[0], primero[1] - ultimo[1]) <= 1e-4) salida.pop();
  }
  return salida;
}

function normalizarCCW(puntos: PuntoLocal[]): PuntoLocal[] {
  const area = dobleAreaPuntos(puntos);
  return area < 0 ? [...puntos].reverse() : puntos;
}

function prepararPoligono(poligono: Posicion[][], origen: LonLat): PoligonoLocal | null {
  const exteriorCoord = anilloAbierto(poligono[0] ?? []);
  if (exteriorCoord.length < 3) return null;
  const exterior = normalizarCCW(
    limpiarAnilloLocal(exteriorCoord.map(([lon, lat]) => aMetrosLocales(lon, lat, origen))),
  );
  if (exterior.length < 3) return null;
  const dobleArea = dobleAreaPuntos(exterior);
  if (Math.abs(dobleArea) < 2) return null;
  const huecos = poligono.slice(1).map((anillo) => {
    const coord = anilloAbierto(anillo);
    return limpiarAnilloLocal(coord.map(([lon, lat]) => aMetrosLocales(lon, lat, origen)));
  }).filter((h) => h.length >= 3);
  return {
    exterior,
    huecos,
    dobleArea,
    centroide: centroidePuntos(exterior, dobleArea),
  };
}

function orient(a: PuntoLocal, b: PuntoLocal, c: PuntoLocal): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function segmentosSeCruzan(a: PuntoLocal, b: PuntoLocal, c: PuntoLocal, d: PuntoLocal): boolean {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  return (
    ((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) &&
    ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0))
  );
}

function puntoEnAnillo(x: number, y: number, anillo: PuntoLocal[]): boolean {
  let dentro = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i];
    const [xj, yj] = anillo[j];
    const cruza = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (cruza) dentro = !dentro;
  }
  return dentro;
}

function puntoEnPoligono(x: number, y: number, poligono: PoligonoLocal): boolean {
  if (!puntoEnAnillo(x, y, poligono.exterior)) return false;
  return !poligono.huecos.some((h) => puntoEnAnillo(x, y, h));
}

function rectanguloDentroDePoligono(anillo: PuntoLocal[], poligono: PoligonoLocal): boolean {
  const centro: PuntoLocal = [
    (anillo[0][0] + anillo[1][0] + anillo[2][0] + anillo[3][0]) / 4,
    (anillo[0][1] + anillo[1][1] + anillo[2][1] + anillo[3][1]) / 4,
  ];
  const muestras: PuntoLocal[] = [...anillo, centro];
  for (let i = 0; i < anillo.length; i++) {
    const a = anillo[i];
    const b = anillo[(i + 1) % anillo.length];
    muestras.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
  }
  if (!muestras.every(([x, y]) => puntoEnPoligono(x, y, poligono))) return false;
  const bordes = [poligono.exterior, ...poligono.huecos];
  for (let i = 0; i < anillo.length; i++) {
    const a = anillo[i];
    const b = anillo[(i + 1) % anillo.length];
    for (const borde of bordes) {
      for (let j = 0; j < borde.length; j++) {
        const c = borde[j];
        const d = borde[(j + 1) % borde.length];
        if (segmentosSeCruzan(a, b, c, d)) return false;
      }
    }
  }
  return true;
}

function hashTexto(texto: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function azar(hash: number, sal: number): number {
  let t = (hash + Math.imul(sal + 1, 0x9e3779b1)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function elegir<T>(lista: T[], r: number): T {
  return lista[Math.min(lista.length - 1, Math.max(0, Math.floor(r * lista.length)))];
}

function direccionEjeLargo(anillo: PuntoLocal[]): PuntoLocal {
  let mejor: PuntoLocal = [1, 0];
  let mejorLargo = 0;
  for (let i = 0; i < anillo.length; i++) {
    const a = anillo[i];
    const b = anillo[(i + 1) % anillo.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const largo = Math.hypot(dx, dy);
    if (largo > mejorLargo) {
      mejorLargo = largo;
      mejor = [dx / largo, dy / largo];
    }
  }
  return mejor;
}

function crearLotes(poligono: PoligonoLocal, hashBase: number, estilo: EstiloEpoca): Lote[] {
  const [ux, uy] = direccionEjeLargo(poligono.exterior);
  const vx = -uy;
  const vy = ux;
  let umin = Infinity;
  let umax = -Infinity;
  let vmin = Infinity;
  let vmax = -Infinity;
  for (const [x, y] of poligono.exterior) {
    const u = x * ux + y * uy;
    const v = x * vx + y * vy;
    umin = Math.min(umin, u);
    umax = Math.max(umax, u);
    vmin = Math.min(vmin, v);
    vmax = Math.max(vmax, v);
  }
  const ancho = umax - umin;
  const fondo = vmax - vmin;
  if (ancho < 2 || fondo < 2) return [];
  const area = Math.abs(poligono.dobleArea) / 2;
  const objetivo = Math.round(area / estilo.divisorLotes + azar(hashBase, 1) * 0.65 - 0.1);
  const nLotes = Math.max(1, Math.min(estilo.maxLotes, objetivo || 1));
  let cols = 1;
  let filas = 1;
  if (nLotes === 2) {
    if (ancho >= fondo) cols = 2;
    else filas = 2;
  } else if (nLotes >= 3) {
    if (ancho >= fondo) cols = 3;
    else filas = 3;
  }
  const aLocal = (u: number, v: number): PuntoLocal => [u * ux + v * vx, u * uy + v * vy];
  const separacion = 0.9 + azar(hashBase, 2) * 0.9;
  const lotes: Lote[] = [];
  for (let fila = 0; fila < filas; fila++) {
    for (let col = 0; col < cols; col++) {
      const u0 = umin + (ancho * col) / cols + separacion;
      const u1 = umin + (ancho * (col + 1)) / cols - separacion;
      const v0 = vmin + (fondo * fila) / filas + separacion;
      const v1 = vmin + (fondo * (fila + 1)) / filas - separacion;
      if (u1 - u0 < 4 || v1 - v0 < 4) continue;
      for (let intento = 0; intento < 3; intento++) {
        const escala = 1 - intento * 0.2;
        const uc = (u0 + u1) / 2;
        const vc = (v0 + v1) / 2;
        const uw = ((u1 - u0) * escala) / 2;
        const vh = ((v1 - v0) * escala) / 2;
        const ua = uc - uw;
        const ub = uc + uw;
        const va = vc - vh;
        const vb = vc + vh;
        const anillo = [aLocal(ua, va), aLocal(ub, va), aLocal(ub, vb), aLocal(ua, vb)];
        if (rectanguloDentroDePoligono(anillo, poligono)) {
          lotes.push({
            anillo,
            rect: { u0: ua, u1: ub, v0: va, v1: vb, ux, uy, vx, vy },
          });
          break;
        }
      }
    }
  }
  if (lotes.length === 0) {
    // Sin huecos, una huella irregular aún puede extruirse completa; con huecos
    // se omite para no tapar el patio o pasaje interior.
    if (poligono.huecos.length > 0) return [];
    lotes.push({ anillo: poligono.exterior.map((p) => [p[0], p[1]] as PuntoLocal) });
  }
  return lotes;
}

const cacheColores = new Map<string, Color>();
function colorHex(hex: string): Color {
  let color = cacheColores.get(hex);
  if (!color) {
    color = new Color(hex);
    cacheColores.set(hex, color);
  }
  return color;
}

const SIN_FACHADA: Punto3 = [0, 0, 0];

function agregarCara(
  positions: number[],
  normals: number[],
  colors: number[],
  fachadas: number[],
  a: Punto3,
  b: Punto3,
  c: Punto3,
  color: Color,
  centro: Punto3,
  fachada: Punto3 = SIN_FACHADA,
): void {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  let nx = uy * vz - uz * vy;
  let ny = uz * vx - ux * vz;
  let nz = ux * vy - uy * vx;
  const largo = Math.hypot(nx, ny, nz);
  if (largo < 1e-9) return;
  nx /= largo;
  ny /= largo;
  nz /= largo;
  const cx = (a[0] + b[0] + c[0]) / 3 - centro[0];
  const cy = (a[1] + b[1] + c[1]) / 3 - centro[1];
  const cz = (a[2] + b[2] + c[2]) / 3 - centro[2];
  if (nx * cx + ny * cy + nz * cz < 0) {
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }
  for (const p of [a, b, c]) {
    positions.push(p[0], p[1], p[2]);
    normals.push(nx, ny, nz);
    colors.push(color.r, color.g, color.b);
    fachadas.push(fachada[0], fachada[1], fachada[2]);
  }
}

function agregarCubiertaPlana(
  positions: number[],
  normals: number[],
  colors: number[],
  fachadas: number[],
  anillo: PuntoLocal[],
  z: number,
  color: Color,
  centro: PuntoLocal,
): void {
  const vectores = anillo.map(([x, y]) => new Vector2(x, y));
  const caras = ShapeUtils.triangulateShape(vectores, []);
  const centro3: Punto3 = [centro[0], centro[1], z - 1];
  for (const [ia, ib, ic] of caras) {
    const a = anillo[ia];
    const b = anillo[ib];
    const c = anillo[ic];
    if (!a || !b || !c) continue;
    agregarCara(
      positions,
      normals,
      colors,
      fachadas,
      [a[0], a[1], z],
      [b[0], b[1], z],
      [c[0], c[1], z],
      color,
      centro3,
      SIN_FACHADA,
    );
  }
}

function agregarParedes(
  positions: number[],
  normals: number[],
  colors: number[],
  fachadas: number[],
  anillo: PuntoLocal[],
  zFondo: number,
  zTecho: number,
  color: Color,
  centro: PuntoLocal,
  fachada: Punto3,
): void {
  const centro3: Punto3 = [centro[0], centro[1], (zFondo + zTecho) / 2];
  for (let i = 0; i < anillo.length; i++) {
    const a = anillo[i];
    const b = anillo[(i + 1) % anillo.length];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) continue;
    const a0: Punto3 = [a[0], a[1], zFondo];
    const b0: Punto3 = [b[0], b[1], zFondo];
    const a1: Punto3 = [a[0], a[1], zTecho];
    const b1: Punto3 = [b[0], b[1], zTecho];
    agregarCara(positions, normals, colors, fachadas, a0, b0, b1, color, centro3, fachada);
    agregarCara(positions, normals, colors, fachadas, a0, b1, a1, color, centro3, fachada);
  }
}

function agregarTechoDosAguas(
  positions: number[],
  normals: number[],
  colors: number[],
  fachadas: number[],
  rect: NonNullable<Lote["rect"]>,
  zAlero: number,
  alturaTecho: number,
  color: Color,
  centro: PuntoLocal,
): void {
  const { u0, u1, v0, v1, ux, uy, vx, vy } = rect;
  const aLocal = (u: number, v: number): PuntoLocal => [u * ux + v * vx, u * uy + v * vy];
  const uMedio = (u0 + u1) / 2;
  const vMedio = (v0 + v1) / 2;
  const zCumbrera = zAlero + alturaTecho;
  const centro3: Punto3 = [centro[0], centro[1], zAlero - 0.5];
  if (u1 - u0 >= v1 - v0) {
    const p0 = aLocal(u0, v0);
    const p1 = aLocal(u1, v0);
    const p2 = aLocal(u1, v1);
    const p3 = aLocal(u0, v1);
    const r0 = aLocal(u0, vMedio);
    const r1 = aLocal(u1, vMedio);
    const p0a: Punto3 = [p0[0], p0[1], zAlero];
    const p1a: Punto3 = [p1[0], p1[1], zAlero];
    const p2a: Punto3 = [p2[0], p2[1], zAlero];
    const p3a: Punto3 = [p3[0], p3[1], zAlero];
    const r0a: Punto3 = [r0[0], r0[1], zCumbrera];
    const r1a: Punto3 = [r1[0], r1[1], zCumbrera];
    agregarCara(positions, normals, colors, fachadas, p0a, p1a, r1a, color, centro3, SIN_FACHADA);
    agregarCara(positions, normals, colors, fachadas, p0a, r1a, r0a, color, centro3, SIN_FACHADA);
    agregarCara(positions, normals, colors, fachadas, p2a, p3a, r0a, color, centro3, SIN_FACHADA);
    agregarCara(positions, normals, colors, fachadas, p2a, r0a, r1a, color, centro3, SIN_FACHADA);
    agregarCara(positions, normals, colors, fachadas, p0a, p3a, r0a, color, centro3, SIN_FACHADA);
    agregarCara(positions, normals, colors, fachadas, p1a, p2a, r1a, color, centro3, SIN_FACHADA);
  } else {
    const p0 = aLocal(u0, v0);
    const p1 = aLocal(u1, v0);
    const p2 = aLocal(u1, v1);
    const p3 = aLocal(u0, v1);
    const r0 = aLocal(uMedio, v0);
    const r1 = aLocal(uMedio, v1);
    const p0a: Punto3 = [p0[0], p0[1], zAlero];
    const p1a: Punto3 = [p1[0], p1[1], zAlero];
    const p2a: Punto3 = [p2[0], p2[1], zAlero];
    const p3a: Punto3 = [p3[0], p3[1], zAlero];
    const r0a: Punto3 = [r0[0], r0[1], zCumbrera];
    const r1a: Punto3 = [r1[0], r1[1], zCumbrera];
    agregarCara(positions, normals, colors, fachadas, p0a, r0a, r1a, color, centro3, SIN_FACHADA);
    agregarCara(positions, normals, colors, fachadas, p0a, r1a, p3a, color, centro3, SIN_FACHADA);
    agregarCara(positions, normals, colors, fachadas, p1a, r0a, r1a, color, centro3, SIN_FACHADA);
    agregarCara(positions, normals, colors, fachadas, p1a, r1a, p2a, color, centro3, SIN_FACHADA);
    agregarCara(positions, normals, colors, fachadas, p0a, p1a, r0a, color, centro3, SIN_FACHADA);
    agregarCara(positions, normals, colors, fachadas, p3a, p2a, r1a, color, centro3, SIN_FACHADA);
  }
}

function rangoElevacion(
  muestras: PuntoLocal[],
  origen: LonLat,
  elevacionBase: (lon: number, lat: number) => number,
): { min: number; max: number } | null {
  let min = Infinity;
  let max = -Infinity;
  for (const [x, y] of muestras) {
    const [lon, lat] = metrosLocalesALonLat(x, y, origen);
    const z = elevacionBase(lon, lat);
    if (!Number.isFinite(z)) continue;
    if (z < min) min = z;
    if (z > max) max = z;
  }
  return Number.isFinite(min) && Number.isFinite(max) ? { min, max } : null;
}

function muestrasApoyoLote(anillo: PuntoLocal[], rect: Lote["rect"]): PuntoLocal[] {
  if (rect) {
    // 5×5 dentro de la huella: el terreno es lineal por triángulos y las aristas
    // del lote capturan los quiebres que lo cruzan.
    const { u0, u1, v0, v1, ux, uy, vx, vy } = rect;
    const lados = 4;
    const muestras: PuntoLocal[] = [];
    for (let iu = 0; iu <= lados; iu++) {
      const u = u0 + ((u1 - u0) * iu) / lados;
      for (let iv = 0; iv <= lados; iv++) {
        const v = v0 + ((v1 - v0) * iv) / lados;
        muestras.push([u * ux + v * vx, u * uy + v * vy]);
      }
    }
    return muestras;
  }
  const muestras: PuntoLocal[] = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < anillo.length; i++) {
    const a = anillo[i];
    const b = anillo[(i + 1) % anillo.length];
    muestras.push(a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    if (a[0] < minX) minX = a[0];
    if (a[0] > maxX) maxX = a[0];
    if (a[1] < minY) minY = a[1];
    if (a[1] > maxY) maxY = a[1];
  }
  for (let ix = 0; ix <= 2; ix++) {
    for (let iy = 0; iy <= 2; iy++) {
      muestras.push([
        minX + ((maxX - minX) * ix) / 2,
        minY + ((maxY - minY) * iy) / 2,
      ]);
    }
  }
  return muestras;
}

function pisosPara(estilo: EstiloEpoca, hash: number, indiceLote: number, areaLote: number): number {
  const r = azar(hash, 30 + indiceLote * 7);
  const rango = estilo.maxPisos - estilo.minPisos + 1;
  let pisos = estilo.minPisos + Math.min(rango - 1, Math.floor(Math.pow(r, 1.45) * rango));
  if (areaLote > 160 && azar(hash, 60 + indiceLote * 5) > 0.5) {
    pisos = Math.min(estilo.maxPisos, pisos + 1);
  }
  if (areaLote < 55 && pisos > estilo.minPisos) pisos -= 1;
  return pisos;
}

export function construirEdificiosSimulados(
  features: Feature[],
  opciones: OpcionesEdificios,
  semilla = "",
): DatosEdificios {
  const origen = opciones.origen;
  const exageracion = limitarExageracion(opciones.exageracion);
  const factor = exageracion / EXAGERACION_DEFECTO;
  const alturaPiso = ALTURA_PISO_M * factor;
  const epoca = obtenerEpoca(opciones.anio);
  const estilo = ESTILOS_EPOCA[epoca];

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const fachadas: number[] = [];
  const cajas: number[] = [];
  const edificios: InfoEdificio[] = [];
  let cantidadManzanas = 0;
  let cantidadEdificios = 0;
  let alturaMin = Infinity;
  let alturaMax = 0;

  features.forEach((feature, indiceFeature) => {
    if (feature.properties.layer !== "012" || !esFeaturePoligono(feature)) return;
    const poligonos = poligonosDeFeature(feature);
    poligonos.forEach((poligono, indicePoligono) => {
      const preparado = prepararPoligono(poligono, origen);
      if (!preparado) return;
      const hashBase = hashTexto(
        `${semilla}:${feature.properties.num_id ?? ""}:${indiceFeature}:${indicePoligono}`,
      );
      const lotes = crearLotes(preparado, hashBase, estilo);
      if (!lotes.length) return;
      cantidadManzanas++;

      lotes.forEach((lote, indiceLote) => {
        const anillo = lote.anillo;
        let dobleAreaLote = dobleAreaPuntos(anillo);
        if (dobleAreaLote < 0) {
          anillo.reverse();
          dobleAreaLote = -dobleAreaLote;
        }
        const centro = lote.rect
          ? [(lote.rect.u0 + lote.rect.u1) / 2, (lote.rect.v0 + lote.rect.v1) / 2] as PuntoLocal
          : centroidePuntos(anillo, dobleAreaLote);
        const centroLocal: PuntoLocal = lote.rect
          ? [
              (centro[0] * lote.rect.ux + centro[1] * lote.rect.vx),
              (centro[0] * lote.rect.uy + centro[1] * lote.rect.vy),
            ]
          : centro;
        // La base se apoya en la cota más alta de la huella para que el terreno no
        // atraviese muros/techos en pendientes; la cimentación baja hasta la más baja.
        const rangoBase = opciones.elevacionBase
          ? rangoElevacion(
              muestrasApoyoLote(anillo, lote.rect),
              origen,
              opciones.elevacionBase,
            )
          : null;
        const base = rangoBase ? rangoBase.max + MARGEN_APOYO_M : 0;
        const baseMin = rangoBase ? rangoBase.min : 0;

        const pisos = pisosPara(estilo, hashBase, indiceLote + 1, dobleAreaLote / 2);
        const alturaParedes = pisos * alturaPiso;
        const colorPared = colorHex(elegir(estilo.colores, azar(hashBase, 100 + indiceLote * 11)));
        const colorTecho = colorHex(elegir(estilo.coloresTejado, azar(hashBase, 200 + indiceLote * 13)));
        const usarDosAguas =
          factor > 0 &&
          !!lote.rect &&
          azar(hashBase, 300 + indiceLote * 17) < estilo.probTejadoDosAguas;
        const anchoLote = lote.rect ? lote.rect.u1 - lote.rect.u0 : 0;
        const fondoLote = lote.rect ? lote.rect.v1 - lote.rect.v0 : 0;
        const alturaTecho = usarDosAguas
          ? Math.min(2.4, Math.max(1, Math.min(anchoLote, fondoLote) * 0.18)) * factor
          : 0;
        const alturaTotal = alturaParedes + alturaTecho;
        const semillaEdificio = azar(hashBase, 500 + indiceLote * 19);
        const zFondo =
          alturaParedes > 0 && opciones.elevacionBase
            ? baseMin - PROFUNDIDAD_CIMENTACION_M * Math.min(1, factor)
            : base;
        if (alturaParedes > 0) {
          const fachadaPared: Punto3 = [semillaEdificio, base, alturaParedes];
          agregarParedes(
            positions,
            normals,
            colors,
            fachadas,
            anillo,
            zFondo,
            base + alturaParedes,
            colorPared,
            centroLocal,
            fachadaPared,
          );
        }
        if (usarDosAguas && lote.rect) {
          agregarTechoDosAguas(
            positions,
            normals,
            colors,
            fachadas,
            lote.rect,
            base + alturaParedes,
            alturaTecho,
            colorTecho,
            centroLocal,
          );
        } else {
          agregarCubiertaPlana(
            positions,
            normals,
            colors,
            fachadas,
            anillo,
            base + alturaParedes,
            colorTecho,
            centroLocal,
          );
        }
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const [x, y] of anillo) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
        cajas.push(minX, minY, zFondo, maxX, maxY, base + alturaTotal);
        edificios.push({
          indice: cantidadEdificios,
          epoca,
          pisos,
          alturaParedes,
          alturaVisual: alturaTotal,
          areaHuellaM2: dobleAreaLote / 2,
          techoDosAguas: usarDosAguas,
          semilla: semillaEdificio,
        });
        cantidadEdificios++;
        if (alturaTotal < alturaMin) alturaMin = alturaTotal;
        if (alturaTotal > alturaMax) alturaMax = alturaTotal;
      });
    });
  });

  const [ox, oy] = lonLatAMercator(origen[0], origen[1]);
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    fachadas: new Float32Array(fachadas),
    cajas: new Float32Array(cajas),
    edificios,
    cantidadManzanas,
    cantidadEdificios,
    cantidadTriangulos: positions.length / 9,
    alturaMin: cantidadEdificios ? alturaMin : 0,
    alturaMax,
    alturaPiso,
    origenMercator: [ox, oy],
    escalaMercator: metrosAMercator(origen[1]),
    epoca,
  };
}
