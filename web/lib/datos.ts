import type { FeatureCollection, HillshadeMeta, Meta, TerrenoDem } from "./tipos";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function rutaPublica(ruta: string): string {
  return `${BASE_PATH}/${ruta.replace(/^\/+/, "")}`;
}

async function pedirJson<T>(ruta: string, signal?: AbortSignal): Promise<T> {
  const respuesta = await fetch(rutaPublica(ruta), { signal, cache: "force-cache" });
  if (!respuesta.ok) {
    throw new Error(`HTTP ${respuesta.status} al cargar ${ruta}`);
  }
  return (await respuesta.json()) as T;
}

export function cargarMeta(signal?: AbortSignal): Promise<Meta> {
  return pedirJson<Meta>("data/meta.json", signal);
}

export function cargarCorte(corte: string, signal?: AbortSignal): Promise<FeatureCollection> {
  return pedirJson<FeatureCollection>(`data/cortes/${corte}.json`, signal);
}

export async function cargarHillshade(signal?: AbortSignal): Promise<HillshadeMeta | null> {
  try {
    return await pedirJson<HillshadeMeta>("data/hillshade.json", signal);
  } catch {
    return null;
  }
}

export async function cargarTerreno(signal?: AbortSignal): Promise<TerrenoDem | null> {
  try {
    return await pedirJson<TerrenoDem>("data/terreno.json", signal);
  } catch {
    return null;
  }
}
