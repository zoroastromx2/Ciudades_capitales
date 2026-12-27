import type { CiudadResumen } from "./tipos";

export function slugCiudad(nombre: string): string {
  return nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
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
        slugCiudad(ciudad.nombre) === valor ||
        ciudad.id.toLowerCase() === valor,
    ) ?? null
  );
}

export function urlConCiudad(href: string, ciudad: CiudadResumen): string {
  const url = new URL(href);
  url.searchParams.set("ciudad", slugCiudad(ciudad.nombre));
  return url.toString();
}
