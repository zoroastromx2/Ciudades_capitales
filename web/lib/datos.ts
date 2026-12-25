import type { CiudadResumen, FeatureCollection, HillshadeMeta, Meta, TerrenoDem } from "./tipos";

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

export function rutaPublica(ruta: string): string {
  return `${BASE_PATH}/${ruta.replace(/^\/+/, "")}`;
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

function esNumero(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isFinite(valor);
}

function esBounds(valor: unknown): boolean {
  return (
    Array.isArray(valor) &&
    valor.length === 2 &&
    valor.every(
      (p) => Array.isArray(p) && p.length === 2 && p.every(esNumero),
    )
  );
}

function esPunto(valor: unknown): boolean {
  return Array.isArray(valor) && valor.length >= 2 && valor.every(esNumero);
}

function esListaPuntos(valor: unknown): boolean {
  return Array.isArray(valor) && valor.every(esPunto);
}

function esPoligonoCoords(valor: unknown): boolean {
  return Array.isArray(valor) && valor.every(esListaPuntos);
}

function esGeometria(valor: unknown): boolean {
  if (!esObjeto(valor) || typeof valor.type !== "string") return false;
  const coords = valor.coordinates;
  switch (valor.type) {
    case "Point":
      return esPunto(coords);
    case "MultiPoint":
    case "LineString":
      return esListaPuntos(coords);
    case "MultiLineString":
      return Array.isArray(coords) && coords.every(esListaPuntos);
    case "Polygon":
      return esPoligonoCoords(coords);
    case "MultiPolygon":
      return Array.isArray(coords) && coords.every(esPoligonoCoords);
    default:
      return false;
  }
}

export function esHillshadeMeta(valor: unknown): valor is HillshadeMeta {
  return (
    esObjeto(valor) &&
    esBounds(valor.bounds) &&
    Array.isArray(valor.variantes) &&
    valor.variantes.every(
      (v) =>
        esObjeto(v) &&
        esNumero(v.factor) &&
        (v.url === null || typeof v.url === "string"),
    )
  );
}

export function esTerrenoDem(valor: unknown): valor is TerrenoDem {
  return (
    esObjeto(valor) &&
    esBounds(valor.bounds) &&
    Array.isArray(valor.elevaciones) &&
    valor.elevaciones.every(esNumero) &&
    esNumero(valor.ancho) &&
    esNumero(valor.alto) &&
    esNumero(valor.elevacionBase)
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
    esBounds(valor.bounds) &&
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
        esGeometria(f.geometry),
    )
  );
}

export function esCiudades(valor: unknown): valor is CiudadResumen[] {
  return (
    Array.isArray(valor) &&
    valor.length > 0 &&
    valor.every((c) => esObjeto(c) && typeof c.id === "string" && typeof c.nombre === "string")
  );
}

export async function cargarCiudades(signal?: AbortSignal): Promise<CiudadResumen[]> {
  const datos = await pedirJson<unknown>("data/ciudades.json", signal);
  if (!esCiudades(datos)) throw new Error("ciudades.json inválido");
  return datos;
}

export async function cargarMeta(localidad: string, signal?: AbortSignal): Promise<Meta> {
  const datos = await pedirJson<unknown>(
    `data/${encodeURIComponent(localidad)}/meta.json`,
    signal,
  );
  if (!esMeta(datos)) throw new Error("meta.json inválido");
  return datos;
}

export async function cargarCorte(
  localidad: string,
  corte: string,
  signal?: AbortSignal,
): Promise<FeatureCollection> {
  const datos = await pedirJson<unknown>(
    `data/${encodeURIComponent(localidad)}/cortes/${encodeURIComponent(corte)}.json`,
    signal,
  );
  if (!esFeatureCollection(datos)) throw new Error(`corte ${corte} inválido`);
  return datos;
}

export async function cargarHillshade(
  localidad: string,
  signal?: AbortSignal,
): Promise<HillshadeMeta | null> {
  try {
    const datos = await pedirJson<unknown>(
      `data/${encodeURIComponent(localidad)}/hillshade.json`,
      signal,
    );
    return esHillshadeMeta(datos) ? datos : null;
  } catch {
    return null;
  }
}

export async function cargarTerreno(
  localidad: string,
  signal?: AbortSignal,
): Promise<TerrenoDem | null> {
  try {
    const datos = await pedirJson<unknown>(
      `data/${encodeURIComponent(localidad)}/terreno.json`,
      signal,
    );
    return esTerrenoDem(datos) ? datos : null;
  } catch {
    return null;
  }
}
