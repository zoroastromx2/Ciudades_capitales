import { esBusqueda, type EntradaBusqueda } from "./busqueda";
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

function esEnteroPositivo(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isInteger(valor) && valor > 0;
}

function esBounds(valor: unknown): boolean {
  return (
    Array.isArray(valor) &&
    valor.length === 2 &&
    valor.every(
      (p) => Array.isArray(p) && p.length === 2 && p.every(esNumero),
    ) &&
    (valor as number[][]).every((p) => p[1] >= -180 && p[1] <= 180 && p[0] >= -90 && p[0] <= 90) &&
    (valor[0] as number[])[0] < (valor[1] as number[])[0] &&
    (valor[0] as number[])[1] < (valor[1] as number[])[1]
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
  if (
    !esObjeto(valor) ||
    typeof valor.fuente !== "string" ||
    !esBounds(valor.bounds) ||
    !Array.isArray(valor.variantes) ||
    valor.variantes.length === 0 ||
    !valor.variantes.every(
      (v) =>
        esObjeto(v) &&
        esNumero(v.factor) &&
        (v.url === null || typeof v.url === "string"),
    )
  ) {
    return false;
  }
  return (
    valor.variantes.some((v) => esObjeto(v) && v.factor === 0 && v.url === null) &&
    valor.variantes.some(
      (v) =>
        esObjeto(v) &&
        esNumero(v.factor) &&
        Math.abs(v.factor - 1) < 1e-6 &&
        typeof v.url === "string" &&
        v.url.length > 0,
    )
  );
}

export function esTerrenoDem(valor: unknown): valor is TerrenoDem {
  return (
    esObjeto(valor) &&
    typeof valor.fuente === "string" &&
    esBounds(valor.bounds) &&
    esEnteroPositivo(valor.ancho) &&
    esEnteroPositivo(valor.alto) &&
    Array.isArray(valor.elevaciones) &&
    valor.elevaciones.length === valor.ancho * valor.alto &&
    valor.elevaciones.every(esNumero) &&
    esNumero(valor.elevacionBase)
  );
}

async function pedirJson<T>(ruta: string, signal?: AbortSignal): Promise<T> {
  if (typeof DecompressionStream === "undefined") {
    throw new Error(
      "Este navegador no soporta datos comprimidos gzip (DecompressionStream).",
    );
  }
  const rutaGz = `${ruta}.gz`;
  // no-cache: revalida con ETag para no reutilizar JSON de un deploy anterior.
  const respuesta = await fetch(rutaPublica(rutaGz), { signal, cache: "no-cache" });
  if (!respuesta.ok) {
    throw new Error(`HTTP ${respuesta.status} al cargar ${rutaGz}`);
  }
  if (!respuesta.body) {
    throw new Error(`Respuesta vacía al cargar ${rutaGz}`);
  }
  const flujo = respuesta.body.pipeThrough(new DecompressionStream("gzip"));
  return (await new Response(flujo).json()) as T;
}

function esStatsValidas(valor: unknown): boolean {
  if (!esObjeto(valor)) return false;
  return Object.values(valor).every(
    (st) =>
      esObjeto(st) &&
      esNumero(st.n) &&
      esNumero(st.n_pol) &&
      esNumero(st.n_line) &&
      esNumero(st.n_point) &&
      esNumero(st.area_ha),
  );
}

function esCorteMeta(valor: unknown): boolean {
  return (
    esObjeto(valor) &&
    typeof valor.corte === "string" &&
    typeof valor.anio === "string" &&
    typeof valor.titulo === "string" &&
    Array.isArray(valor.capas) &&
    valor.capas.every(
      (c) =>
        esObjeto(c) &&
        typeof c.layer === "string" &&
        typeof c.nombre === "string" &&
        typeof c.color === "string",
    ) &&
    esStatsValidas(valor.stats)
  );
}

export function esMeta(valor: unknown): valor is Meta {
  return (
    esObjeto(valor) &&
    typeof valor.ciudad === "string" &&
    typeof valor.localidad === "string" &&
    (valor.slug === undefined ||
      (typeof valor.slug === "string" && valor.slug.length > 0)) &&
    (valor.aliases === undefined ||
      (Array.isArray(valor.aliases) &&
        valor.aliases.every((a) => typeof a === "string" && a.length > 0))) &&
    typeof valor.crs_origen === "string" &&
    esBounds(valor.bounds) &&
    Array.isArray(valor.cortes) &&
    valor.cortes.length > 0 &&
    valor.cortes.every(esCorteMeta) &&
    Array.isArray(valor.capas) &&
    valor.capas.every(
      (c) =>
        esObjeto(c) &&
        typeof c.layer === "string" &&
        typeof c.nombre === "string" &&
        typeof c.color === "string",
    )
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
  if (!Array.isArray(valor) || valor.length === 0) return false;
  const ids = new Set<string>();
  return valor.every((c) => {
    if (
      !esObjeto(c) ||
      typeof c.id !== "string" ||
      !c.id ||
      typeof c.nombre !== "string" ||
      !c.nombre ||
      (c.slug !== undefined &&
        (typeof c.slug !== "string" || !c.slug)) ||
      (c.aliases !== undefined &&
        (!Array.isArray(c.aliases) ||
          c.aliases.some((a) => typeof a !== "string" || !a))) ||
      ids.has(c.id)
    ) {
      return false;
    }
    ids.add(c.id);
    return true;
  });
}

export async function cargarCiudades(signal?: AbortSignal): Promise<CiudadResumen[]> {
  const datos = await pedirJson<unknown>("data/ciudades.json", signal);
  if (!esCiudades(datos)) throw new Error("ciudades.json.gz inválido");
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
    if (!esHillshadeMeta(datos)) throw new Error("hillshade.json inválido");
    return datos;
  } catch (err) {
    if (signal?.aborted) return null;
    throw err;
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
    if (!esTerrenoDem(datos)) throw new Error("terreno.json inválido");
    return datos;
  } catch (err) {
    if (signal?.aborted) return null;
    throw err;
  }
}

export async function cargarBusqueda(
  localidad: string,
  signal?: AbortSignal,
): Promise<EntradaBusqueda[]> {
  try {
    const datos = await pedirJson<unknown>(
      `data/${encodeURIComponent(localidad)}/buscar.json`,
      signal,
    );
    return esBusqueda(datos) ? datos : [];
  } catch {
    return [];
  }
}
