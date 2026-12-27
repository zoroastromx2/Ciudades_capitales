import { paletaCapa } from "./capas";
import { aMetrosLocales, type LonLat } from "./mercator";
import type { CapaMeta, Feature, FeatureProperties } from "./tipos";

export const OFFSET_INSIGNIA_Y = 12;
export const RADIO_PUNTO_INSIGNIA = 4;
export const BONO_PRIORIDAD_INSIGNIA = 1000;

export interface EtiquetaDato {
  texto: string;
  layer: string;
  localX: number;
  localY: number;
  z: number;
  color: string;
  altura: number;
  rotacion: number;
  giraConMapa: boolean;
  esInsignia: boolean;
  prioridad: number;
}

export function esPuntoInsignia(props: FeatureProperties, colorCapa?: string): boolean {
  return props.tabla === "R" || String(colorCapa) === "3";
}

const CAPAS_VIALIDAD = new Set([
  "200", "201", "202", "203", "204", "205", "206", "208", "209",
  "20A", "20B", "20D", "20G", "20H", "20I", "20J",
]);

const CAPAS_HIDROGRAFIA = new Set([
  "100", "101", "102", "105", "112", "113", "115",
  "220", "221", "222", "224", "225", "22A", "230",
]);

export function esCapaVialidad(layer: string): boolean {
  return CAPAS_VIALIDAD.has(layer);
}

export function esCapaHorizontal(layer: string): boolean {
  return !CAPAS_VIALIDAD.has(layer) && (CAPAS_HIDROGRAFIA.has(layer) || layer === "210");
}

export interface OpcionesEtiquetas {
  origen: LonLat;
  capasVisibles: ReadonlySet<string>;
  capasPorLayer: ReadonlyMap<string, CapaMeta>;
  elevacion: (lon: number, lat: number) => number;
}

export interface CajaEtiqueta {
  esquinas: [number, number][];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface CandidataEtiqueta {
  prioridad: number;
  texto: string;
  caja: CajaEtiqueta | null;
}

export function normalizarRotacion(angulo: unknown): number {
  let a = ((Number(angulo) || 0) % 360 + 360) % 360;
  if (a > 90 && a < 270) a -= 180;
  return a === 0 ? 0 : -a;
}

export function normalizarOrientacion(angulo: number): number {
  let a = ((angulo + 180) % 360 + 360) % 360 - 180;
  if (a > 90) a -= 180;
  else if (a <= -90) a += 180;
  return a;
}

export function tamanoEtiqueta(altura: number, zoom: number, zoomRef: number): number {
  const base = Math.min(altura || 7, 18);
  return base * Math.min(1, Math.pow(2, zoom - zoomRef));
}

export function prioridadEtiqueta(altura: number, color?: string): number {
  const c = String(color);
  const impulso = c === "3" || c === "5" || c === "6" ? 3 : c === "35" ? 1 : 0;
  return (altura || 7) * 10 + impulso;
}

export function construirEtiquetas(features: Feature[], opciones: OpcionesEtiquetas): EtiquetaDato[] {
  const { origen, capasVisibles, capasPorLayer, elevacion } = opciones;
  const etiquetas: EtiquetaDato[] = [];
  for (const feature of features) {
    if (feature.geometry.type !== "Point") continue;
    const props = feature.properties;
    if (!capasVisibles.has(props.layer)) continue;
    const capa = capasPorLayer.get(props.layer);
    if (!capa) continue;
    const coords = feature.geometry.coordinates as [number, number];
    if (!Array.isArray(coords) || coords.length < 2) continue;
    const [lon, lat] = coords;
    const texto = String(props.etiqueta ?? capa.nombre).replace(/\s+/g, " ").trim();
    if (!texto) continue;
    const altura = Number(props.altura) || 7;
    const [localX, localY] = aMetrosLocales(lon, lat, origen);
    const esInsignia = esPuntoInsignia(props, capa.color);
    const giraConMapa = !esInsignia && esCapaVialidad(props.layer);
    etiquetas.push({
      texto,
      layer: props.layer,
      localX,
      localY,
      z: elevacion(lon, lat) + 1.5,
      color: paletaCapa(capa.color).etiqueta,
      altura,
      rotacion: esInsignia
        ? 0
        : esCapaHorizontal(props.layer)
          ? 0
          : normalizarRotacion(props.angulo),
      giraConMapa,
      esInsignia,
      prioridad:
        prioridadEtiqueta(altura, capa.color) +
        (esInsignia ? BONO_PRIORIDAD_INSIGNIA : 0),
    });
  }
  return etiquetas;
}

export function cajaEtiqueta(
  x: number,
  y: number,
  ancho: number,
  alto: number,
  rotacion: number,
): CajaEtiqueta {
  // Ancla en la esquina inferior izquierda (x, y); rotación en grados, sentido horario en pantalla.
  const rad = (rotacion * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const locales: [number, number][] = [
    [0, 0],
    [ancho, 0],
    [ancho, -alto],
    [0, -alto],
  ];
  const esquinas = locales.map(([px, py]) => {
    return [x + px * cos - py * sin, y + px * sin + py * cos] as [number, number];
  });
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [ex, ey] of esquinas) {
    minX = Math.min(minX, ex);
    minY = Math.min(minY, ey);
    maxX = Math.max(maxX, ex);
    maxY = Math.max(maxY, ey);
  }
  return { esquinas, minX, minY, maxX, maxY };
}

export function cajaEtiquetaInsignia(
  x: number,
  y: number,
  ancho: number,
  alto: number,
): CajaEtiqueta {
  const minX = x - ancho / 2;
  const maxX = x + ancho / 2;
  const minY = y - alto - OFFSET_INSIGNIA_Y;
  const maxY = y + RADIO_PUNTO_INSIGNIA;
  return {
    esquinas: [
      [minX, minY],
      [maxX, minY],
      [maxX, maxY],
      [minX, maxY],
    ],
    minX,
    minY,
    maxX,
    maxY,
  };
}

export function seTraslapan(a: CajaEtiqueta, b: CajaEtiqueta, margen: number): boolean {
  const poligonos = [a.esquinas, b.esquinas];
  for (let p = 0; p < 2; p++) {
    const poli = poligonos[p];
    for (let i = 0; i < 2; i++) {
      const ax = poli[i + 1][0] - poli[i][0];
      const ay = poli[i + 1][1] - poli[i][1];
      const nx = -ay;
      const ny = ax;
      let minA = Infinity;
      let maxA = -Infinity;
      let minB = Infinity;
      let maxB = -Infinity;
      for (let k = 0; k < 4; k++) {
        const da = a.esquinas[k][0] * nx + a.esquinas[k][1] * ny;
        const db = b.esquinas[k][0] * nx + b.esquinas[k][1] * ny;
        if (da < minA) minA = da;
        if (da > maxA) maxA = da;
        if (db < minB) minB = db;
        if (db > maxB) maxB = db;
      }
      if (maxA + margen <= minB || maxB + margen <= minA) return false;
    }
  }
  return true;
}

export function colocarEtiquetas(
  candidatas: CandidataEtiqueta[],
  descartar?: (indice: number) => boolean,
): boolean[] {
  const visibles = candidatas.map(() => false);
  const orden = candidatas
    .map((c, indice) => ({ c, indice }))
    .filter(({ c }) => c.caja !== null)
    .sort(
      (a, b) =>
        b.c.prioridad - a.c.prioridad || a.c.texto.length - b.c.texto.length,
    );
  const CELDA = 80;
  const MARGEN = 2;
  const celdas = new Map<string, number[]>();
  const puestas: CajaEtiqueta[] = [];
  for (const { c, indice } of orden) {
    const caja = c.caja as CajaEtiqueta;
    const cx0 = Math.floor(caja.minX / CELDA);
    const cx1 = Math.floor(caja.maxX / CELDA);
    const cy0 = Math.floor(caja.minY / CELDA);
    const cy1 = Math.floor(caja.maxY / CELDA);
    let choque = false;
    const revisados = new Set<number>();
    for (let cx = cx0; cx <= cx1 && !choque; cx++) {
      for (let cy = cy0; cy <= cy1 && !choque; cy++) {
        const lista = celdas.get(`${cx},${cy}`);
        if (!lista) continue;
        for (const idx of lista) {
          if (revisados.has(idx)) continue;
          revisados.add(idx);
          if (seTraslapan(caja, puestas[idx], MARGEN)) {
            choque = true;
            break;
          }
        }
      }
    }
    if (choque) continue;
    if (descartar?.(indice)) continue;
    visibles[indice] = true;
    const n = puestas.length;
    puestas.push(caja);
    for (let gx = cx0; gx <= cx1; gx++) {
      for (let gy = cy0; gy <= cy1; gy++) {
        const clave = `${gx},${gy}`;
        const lista = celdas.get(clave);
        if (lista) lista.push(n);
        else celdas.set(clave, [n]);
      }
    }
  }
  return visibles;
}
