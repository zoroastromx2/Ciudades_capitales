import type { EntradaBusqueda } from "./busqueda";
import { aMetrosLocales } from "./mercator";
import type { CorteMeta, Meta } from "./tipos";

export interface ParadaTour {
  id: string;
  titulo: string;
  descripcion: string;
  lon: number;
  lat: number;
  zoom: number;
  pitch: number;
  bearing: number;
  duracionMs: number;
  pausaMs: number;
}

const DISTANCIA_MIN_M = 350;

function distanciaLocalM(
  a: [number, number],
  b: [number, number],
  origen: [number, number],
): number {
  const [ax, ay] = aMetrosLocales(a[0], a[1], origen);
  const [bx, by] = aMetrosLocales(b[0], b[1], origen);
  return Math.hypot(ax - bx, ay - by);
}

export function construirParadasTour(
  meta: Meta,
  corte: CorteMeta,
  busqueda: readonly EntradaBusqueda[],
): ParadaTour[] {
  const [[latMin, lonMin], [latMax, lonMax]] = meta.bounds;
  const centroLon = (lonMin + lonMax) / 2;
  const centroLat = (latMin + latMax) / 2;
  const origen: [number, number] = [centroLon, centroLat];
  const anchoM = Math.max(
    500,
    distanciaLocalM([lonMin, centroLat], [lonMax, centroLat], origen),
  );
  const altoM = Math.max(
    500,
    distanciaLocalM([centroLon, latMin], [centroLon, latMax], origen),
  );
  const radioM = Math.max(anchoM, altoM);
  const zoomGeneral = Math.max(12.2, Math.min(14.8, 15.2 - Math.log2(radioM / 900)));

  const paradas: ParadaTour[] = [
    {
      id: "general",
      titulo: `Vista general · ${corte.anio}`,
      descripcion: `${meta.ciudad} en su contexto topográfico.`,
      lon: centroLon,
      lat: centroLat,
      zoom: zoomGeneral,
      pitch: 48,
      bearing: -16,
      duracionMs: 1600,
      pausaMs: 2800,
    },
  ];

  const candidatos = busqueda
    .filter((e) => e[1] === corte.corte && e[0].trim().length > 0)
    .slice()
    .sort((a, b) => b[6] - a[6] || a[0].localeCompare(b[0], "es"));

  const elegidos: EntradaBusqueda[] = [];
  for (const entrada of candidatos) {
    if (elegidos.length >= 2) break;
    const muyCerca = elegidos.some(
      (prev) =>
        distanciaLocalM([prev[4], prev[5]], [entrada[4], entrada[5]], origen) < DISTANCIA_MIN_M,
    );
    if (!muyCerca) elegidos.push(entrada);
  }

  if (elegidos[0]) {
    paradas.push({
      id: "hito-1",
      titulo: elegidos[0][0],
      descripcion: `Traza y volumen simulado alrededor de ${elegidos[0][0]} (${corte.anio}).`,
      lon: elegidos[0][4],
      lat: elegidos[0][5],
      zoom: Math.min(16.6, zoomGeneral + 2.1),
      pitch: 60,
      bearing: 22,
      duracionMs: 2100,
      pausaMs: 3200,
    });
  } else {
    paradas.push({
      id: "centro",
      titulo: "Núcleo central",
      descripcion: `Acercamiento oblicuo al centro de ${meta.ciudad} (${corte.anio}).`,
      lon: centroLon,
      lat: centroLat,
      zoom: Math.min(16.2, zoomGeneral + 1.8),
      pitch: 60,
      bearing: 20,
      duracionMs: 2000,
      pausaMs: 3000,
    });
  }

  if (elegidos[1]) {
    paradas.push({
      id: "hito-2",
      titulo: elegidos[1][0],
      descripcion: `Segundo eje histórico visible en ${corte.anio}.`,
      lon: elegidos[1][4],
      lat: elegidos[1][5],
      zoom: Math.min(16.4, zoomGeneral + 1.8),
      pitch: 56,
      bearing: -42,
      duracionMs: 2100,
      pausaMs: 3200,
    });
  }

  paradas.push({
    id: "horizonte",
    titulo: "Perfil y relieve",
    descripcion: `Lectura panorámica de la expansión urbana y la topografía circundante.`,
    lon: centroLon + (lonMax - lonMin) * 0.14,
    lat: centroLat - (latMax - latMin) * 0.12,
    zoom: Math.max(11.9, zoomGeneral - 0.15),
    pitch: 64,
    bearing: 52,
    duracionMs: 2200,
    pausaMs: 3200,
  });

  return paradas;
}
