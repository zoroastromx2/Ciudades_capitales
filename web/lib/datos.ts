import type { FeatureCollection, HillshadeMeta, Meta, TerrenoDem } from "./tipos";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function rutaPublica(ruta: string): string {
  return `${BASE_PATH}/${ruta.replace(/^\/+/, "")}`;
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

export function esHillshadeMeta(valor: unknown): valor is HillshadeMeta {
  return (
    esObjeto(valor) &&
    Array.isArray(valor.bounds) &&
    Array.isArray(valor.variantes) &&
    valor.variantes.every(
      (v) =>
        esObjeto(v) &&
        typeof v.factor === "number" &&
        (v.url === null || typeof v.url === "string"),
    )
  );
}

export function esTerrenoDem(valor: unknown): valor is TerrenoDem {
  return (
    esObjeto(valor) &&
    Array.isArray(valor.bounds) &&
    Array.isArray(valor.elevaciones) &&
    typeof valor.ancho === "number" &&
    typeof valor.alto === "number" &&
    typeof valor.elevacionBase === "number"
  );
}

async function pedirJson<T>(ruta: string, signal?: AbortSignal): Promise<T> {
  // no-cache: revalida con ETag para no reutilizar JSON de un deploy anterior.
  const respuesta = await fetch(rutaPublica(ruta), { signal, cache: "no-cache" });
  if (!respuesta.ok) {
    throw new Error(`HTTP ${respuesta.status} al cargar ${ruta}`);
  }
  return (await respuesta.json()) as T;
}

function esCorteMeta(valor: unknown): boolean {
  return (
    esObjeto(valor) &&
    typeof valor.corte === "string" &&
    typeof valor.anio === "string" &&
    Array.isArray(valor.capas) &&
    valor.capas.every(
      (c) =>
        esObjeto(c) &&
        typeof c.layer === "string" &&
        typeof c.nombre === "string" &&
        typeof c.color === "string",
    ) &&
    esObjeto(valor.stats)
  );
}

export function esMeta(valor: unknown): valor is Meta {
  return (
    esObjeto(valor) &&
    typeof valor.ciudad === "string" &&
    typeof valor.localidad === "string" &&
    Array.isArray(valor.bounds) &&
    valor.bounds.length === 2 &&
    Array.isArray(valor.cortes) &&
    valor.cortes.length > 0 &&
    valor.cortes.every(esCorteMeta)
  );
}

export function esFeatureCollection(valor: unknown): valor is FeatureCollection {
  return (
    esObjeto(valor) &&
    valor.type === "FeatureCollection" &&
    Array.isArray(valor.features) &&
    valor.features.every(
      (f) =>
        esObjeto(f) &&
        esObjeto(f.properties) &&
        typeof f.properties.layer === "string" &&
        esObjeto(f.geometry) &&
        typeof f.geometry.type === "string" &&
        "coordinates" in f.geometry,
    )
  );
}

export async function cargarMeta(signal?: AbortSignal): Promise<Meta> {
  const datos = await pedirJson<unknown>("data/meta.json", signal);
  if (!esMeta(datos)) throw new Error("meta.json inválido");
  return datos;
}

export async function cargarCorte(corte: string, signal?: AbortSignal): Promise<FeatureCollection> {
  const datos = await pedirJson<unknown>(`data/cortes/${corte}.json`, signal);
  if (!esFeatureCollection(datos)) throw new Error(`corte ${corte} inválido`);
  return datos;
}

export async function cargarHillshade(signal?: AbortSignal): Promise<HillshadeMeta | null> {
  try {
    const datos = await pedirJson<unknown>("data/hillshade.json", signal);
    return esHillshadeMeta(datos) ? datos : null;
  } catch {
    return null;
  }
}

export async function cargarTerreno(signal?: AbortSignal): Promise<TerrenoDem | null> {
  try {
    const datos = await pedirJson<unknown>("data/terreno.json", signal);
    return esTerrenoDem(datos) ? datos : null;
  } catch {
    return null;
  }
}
