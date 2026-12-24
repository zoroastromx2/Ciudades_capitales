export type LonLat = [number, number];

export const RADIO_TIERRA_M = 6378137;
export const ALTURA_UNIFORME_M = 150;
export const EXAGERACION_MIN = 0;
export const EXAGERACION_MAX = 0.5;
export const EXAGERACION_DEFECTO = 0.1;
export const METROS_POR_GRADO_LAT = 110540;
export const METROS_POR_GRADO_LON_ECUADOR = 111320;

export function lonLatAMercator(lon: number, lat: number): [number, number] {
  const x = (lon + 180) / 360;
  const seno = Math.sin((lat * Math.PI) / 180);
  const y = 0.5 - Math.log((1 + seno) / (1 - seno)) / (4 * Math.PI);
  return [x, y];
}

export function metrosAMercator(lat: number): number {
  return 1 / (2 * Math.PI * RADIO_TIERRA_M * Math.cos((lat * Math.PI) / 180));
}

export function limitarExageracion(valor: number): number {
  if (!Number.isFinite(valor)) return EXAGERACION_DEFECTO;
  return Math.min(EXAGERACION_MAX, Math.max(EXAGERACION_MIN, valor));
}

export function alturaVisualManzana(exageracion = EXAGERACION_DEFECTO): number {
  return ALTURA_UNIFORME_M * limitarExageracion(exageracion);
}

export function aMetrosLocales(
  lon: number,
  lat: number,
  origen: LonLat,
): [number, number] {
  const cosLat = Math.cos((origen[1] * Math.PI) / 180);
  const x = (lon - origen[0]) * METROS_POR_GRADO_LON_ECUADOR * cosLat;
  // En Web Mercator la Y crece hacia el sur; usamos la misma convención local.
  const y = -(lat - origen[1]) * METROS_POR_GRADO_LAT;
  return [x, y];
}

export function metrosLocalesALonLat(x: number, y: number, origen: LonLat): LonLat {
  const cosLat = Math.cos((origen[1] * Math.PI) / 180);
  return [
    origen[0] + x / (METROS_POR_GRADO_LON_ECUADOR * cosLat),
    origen[1] - y / METROS_POR_GRADO_LAT,
  ];
}

export function areaAnilloM2(anillo: LonLat[], origen: LonLat): number {
  if (anillo.length < 3) return 0;
  let suma = 0;
  for (let i = 0; i < anillo.length; i++) {
    const [x1, y1] = aMetrosLocales(anillo[i][0], anillo[i][1], origen);
    const siguiente = anillo[(i + 1) % anillo.length];
    const [x2, y2] = aMetrosLocales(siguiente[0], siguiente[1], origen);
    suma += x1 * y2 - x2 * y1;
  }
  return Math.abs(suma) / 2;
}
