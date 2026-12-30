import type { CiudadResumen } from "./tipos";

export function slugCiudad(nombre: string): string {
  return nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function slugCiudadResumen(ciudad: CiudadResumen): string {
  return ciudad.slug?.trim() || slugCiudad(ciudad.nombre);
}

export function ciudadDesdeUrl(
  ciudades: readonly CiudadResumen[],
  search: string,
): CiudadResumen | null {
  const parametro = new URLSearchParams(search).get("ciudad");
  if (!parametro) return null;
  const valor = parametro.trim().toLowerCase();
  if (!valor) return null;
  return (
    ciudades.find(
      (ciudad) =>
        slugCiudadResumen(ciudad) === valor ||
        slugCiudad(ciudad.nombre) === valor ||
        ciudad.id.toLowerCase() === valor ||
        (ciudad.aliases ?? []).some((alias) => alias.toLowerCase() === valor),
    ) ?? null
  );
}

export function urlConCiudad(href: string, ciudad: CiudadResumen): string {
  const url = new URL(href);
  url.searchParams.set("ciudad", slugCiudadResumen(ciudad));
  return url.toString();
}

export interface EstadoUrl {
  anio: string | null;
  vista3D: boolean | null;
  capas: string[] | null;
}

export interface OpcionesUrlEstado {
  ciudad: CiudadResumen;
  anio?: string | null;
  vista3D?: boolean;
  capas?: readonly string[];
}

export function estadoDesdeUrl(search: string): EstadoUrl {
  const params = new URLSearchParams(search);
  const anioRaw = params.get("anio")?.trim() ?? "";
  const vistaRaw = params.get("vista")?.trim().toLowerCase() ?? "";
  const capasRaw = params.get("capas");
  let capas: string[] | null = null;
  if (capasRaw !== null) {
    const lista = capasRaw
      .split(",")
      .map((c) => c.trim())
      .filter((c) => c.length > 0);
    capas = Array.from(new Set(lista));
  }
  return {
    anio: anioRaw || null,
    vista3D: vistaRaw === "3d" ? true : vistaRaw === "2d" ? false : null,
    capas,
  };
}

export function urlConEstado(href: string, estado: OpcionesUrlEstado): string {
  const url = new URL(href);
  url.searchParams.set("ciudad", slugCiudadResumen(estado.ciudad));
  if (estado.anio) {
    url.searchParams.set("anio", estado.anio);
  }
  if (typeof estado.vista3D === "boolean") {
    url.searchParams.set("vista", estado.vista3D ? "3d" : "2d");
  }
  if (estado.capas) {
    if (estado.capas.length > 0) {
      url.searchParams.set("capas", Array.from(new Set(estado.capas)).sort().join(","));
    } else {
      url.searchParams.set("capas", "");
    }
  }
  return url.toString();
}
