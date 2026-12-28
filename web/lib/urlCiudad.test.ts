import { describe, expect, it } from "vitest";
import {
  ciudadDesdeUrl,
  estadoDesdeUrl,
  slugCiudad,
  urlConCiudad,
  urlConEstado,
} from "./urlCiudad";
import type { CiudadResumen } from "./tipos";

const ciudades: CiudadResumen[] = [
  { id: "AGUASCA", nombre: "Aguascalientes" },
  { id: "MEXICALI", nombre: "Baja California" },
  { id: "LAPAZ", nombre: "Baja California Sur" },
  { id: "HERMOSIL", nombre: "Sonora" },
  { id: "CDMX", nombre: "Ciudad de México", slug: "cdmx" },
];

describe("URL por ciudad", () => {
  it("genera slugs legibles sin acentos", () => {
    expect(slugCiudad("Aguascalientes")).toBe("aguascalientes");
    expect(slugCiudad("Baja California Sur")).toBe("baja-california-sur");
    expect(slugCiudad("Sonora")).toBe("sonora");
    expect(slugCiudad("Ciudad de México")).toBe("ciudad-de-mexico");
    expect(slugCiudad("  México  ")).toBe("mexico");
  });

  it("encuentra la ciudad por slug o por id sin distinguir mayúsculas", () => {
    expect(ciudadDesdeUrl(ciudades, "?ciudad=sonora")?.id).toBe("HERMOSIL");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=baja-california-sur")?.id).toBe("LAPAZ");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=hermosil")?.id).toBe("HERMOSIL");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=HERMOSIL")?.id).toBe("HERMOSIL");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=cdmx")?.id).toBe("CDMX");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=CDMX")?.id).toBe("CDMX");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=ciudad-de-mexico")?.id).toBe("CDMX");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=desconocida")).toBeNull();
    expect(ciudadDesdeUrl(ciudades, "")).toBeNull();
    expect(ciudadDesdeUrl(ciudades, "?otro=1")).toBeNull();
  });

  it("actualiza el parámetro ciudad conservando otros parámetros y el hash", () => {
    const url = urlConCiudad(
      "https://zoroastromx2.github.io/Ciudades_capitales/?x=1#mapa",
      ciudades[3],
    );
    const parsed = new URL(url);
    expect(parsed.pathname).toBe("/Ciudades_capitales/");
    expect(parsed.searchParams.get("ciudad")).toBe("sonora");
    expect(parsed.searchParams.get("x")).toBe("1");
    expect(parsed.hash).toBe("#mapa");
    const local = new URL(
      urlConCiudad("http://localhost:3000/?ciudad=aguascalientes", ciudades[3]),
    );
    expect(local.searchParams.get("ciudad")).toBe("sonora");
    const cdmx = new URL(
      urlConCiudad("http://localhost:3000/?ciudad=aguascalientes", ciudades[4]),
    );
    expect(cdmx.searchParams.get("ciudad")).toBe("cdmx");
  });

  it("lee y sincroniza año, vista 3D y capas en la URL", () => {
    expect(estadoDesdeUrl("?ciudad=sonora&anio=1965&vista=3d&capas=501,012,501")).toEqual({
      anio: "1965",
      vista3D: true,
      capas: ["501", "012"],
    });
    expect(estadoDesdeUrl("?vista=2d&capas=")).toEqual({
      anio: null,
      vista3D: false,
      capas: [],
    });
    const url = urlConEstado("http://localhost:3000/?otro=1#sec", {
      ciudad: ciudades[0],
      anio: "1918",
      vista3D: true,
      capas: ["503", "012"],
    });
    const parsed = new URL(url);
    expect(parsed.searchParams.get("ciudad")).toBe("aguascalientes");
    expect(parsed.searchParams.get("anio")).toBe("1918");
    expect(parsed.searchParams.get("vista")).toBe("3d");
    expect(parsed.searchParams.get("capas")).toBe("012,503");
    expect(parsed.searchParams.get("otro")).toBe("1");
    expect(parsed.hash).toBe("#sec");
    const cdmx = new URL(
      urlConEstado("http://localhost:3000/", {
        ciudad: ciudades[4],
        anio: "1880",
      }),
    );
    expect(cdmx.searchParams.get("ciudad")).toBe("cdmx");
    expect(cdmx.searchParams.get("anio")).toBe("1880");
  });
});
