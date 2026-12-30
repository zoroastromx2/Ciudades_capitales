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
  { id: "MEXICALI", nombre: "Mexicali", aliases: ["baja-california"] },
  { id: "LAPAZ", nombre: "La Paz", aliases: ["baja-california-sur"] },
  { id: "CAMPECHE", nombre: "Campeche" },
  { id: "SALTILLO", nombre: "Saltillo", aliases: ["coahuila"] },
  { id: "HERMOSIL", nombre: "Hermosillo", aliases: ["sonora"] },
  { id: "CDMX", nombre: "Ciudad de México", slug: "cdmx" },
  { id: "GUADALA", nombre: "Guadalajara" },
  { id: "MONTERRE", nombre: "Monterrey" },
];
const HERMOSIL = ciudades.find((c) => c.id === "HERMOSIL")!;
const CDMX = ciudades.find((c) => c.id === "CDMX")!;
const GUADALA = ciudades.find((c) => c.id === "GUADALA")!;

describe("URL por ciudad", () => {
  it("genera slugs legibles sin acentos", () => {
    expect(slugCiudad("Aguascalientes")).toBe("aguascalientes");
    expect(slugCiudad("Baja California Sur")).toBe("baja-california-sur");
    expect(slugCiudad("La Paz")).toBe("la-paz");
    expect(slugCiudad("Guadalajara")).toBe("guadalajara");
    expect(slugCiudad("Monterrey")).toBe("monterrey");
    expect(slugCiudad("Ciudad de México")).toBe("ciudad-de-mexico");
    expect(slugCiudad("  México  ")).toBe("mexico");
  });

  it("encuentra la ciudad por slug canónico, alias, slug derivado o id", () => {
    expect(ciudadDesdeUrl(ciudades, "?ciudad=hermosillo")?.id).toBe("HERMOSIL");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=sonora")?.id).toBe("HERMOSIL");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=baja-california-sur")?.id).toBe("LAPAZ");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=la-paz")?.id).toBe("LAPAZ");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=hermosil")?.id).toBe("HERMOSIL");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=HERMOSIL")?.id).toBe("HERMOSIL");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=cdmx")?.id).toBe("CDMX");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=CDMX")?.id).toBe("CDMX");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=ciudad-de-mexico")?.id).toBe("CDMX");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=guadalajara")?.id).toBe("GUADALA");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=monterrey")?.id).toBe("MONTERRE");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=desconocida")).toBeNull();
    expect(ciudadDesdeUrl(ciudades, "")).toBeNull();
    expect(ciudadDesdeUrl(ciudades, "?otro=1")).toBeNull();
  });

  it("actualiza el parámetro ciudad conservando otros parámetros y el hash", () => {
    const url = urlConCiudad(
      "https://zoroastromx2.github.io/Ciudades_capitales/?x=1#mapa",
      HERMOSIL,
    );
    const parsed = new URL(url);
    expect(parsed.pathname).toBe("/Ciudades_capitales/");
    expect(parsed.searchParams.get("ciudad")).toBe("hermosillo");
    expect(parsed.searchParams.get("x")).toBe("1");
    expect(parsed.hash).toBe("#mapa");
    const local = new URL(
      urlConCiudad("http://localhost:3000/?ciudad=sonora", HERMOSIL),
    );
    expect(local.searchParams.get("ciudad")).toBe("hermosillo");
    const cdmx = new URL(
      urlConCiudad("http://localhost:3000/?ciudad=aguascalientes", CDMX),
    );
    expect(cdmx.searchParams.get("ciudad")).toBe("cdmx");
    const guadalajara = new URL(
      urlConCiudad("http://localhost:3000/?ciudad=aguascalientes", GUADALA),
    );
    expect(guadalajara.searchParams.get("ciudad")).toBe("guadalajara");
  });

  it("lee y sincroniza año, vista 3D y capas en la URL", () => {
    expect(estadoDesdeUrl("?ciudad=hermosillo&anio=1965&vista=3d&capas=501,012,501")).toEqual({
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
      urlConEstado("http://localhost:3000/?ciudad=sonora", {
        ciudad: CDMX,
        anio: "1880",
      }),
    );
    expect(cdmx.searchParams.get("ciudad")).toBe("cdmx");
    expect(cdmx.searchParams.get("anio")).toBe("1880");
  });
});
