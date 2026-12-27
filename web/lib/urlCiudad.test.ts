import { describe, expect, it } from "vitest";
import { ciudadDesdeUrl, slugCiudad, urlConCiudad } from "./urlCiudad";
import type { CiudadResumen } from "./tipos";

const ciudades: CiudadResumen[] = [
  { id: "AGUASCA", nombre: "Aguascalientes" },
  { id: "MEXICALI", nombre: "Baja California" },
  { id: "LAPAZ", nombre: "Baja California Sur" },
  { id: "HERMOSIL", nombre: "Sonora" },
];

describe("URL por ciudad", () => {
  it("genera slugs legibles sin acentos", () => {
    expect(slugCiudad("Aguascalientes")).toBe("aguascalientes");
    expect(slugCiudad("Baja California Sur")).toBe("baja-california-sur");
    expect(slugCiudad("Sonora")).toBe("sonora");
    expect(slugCiudad("  México  ")).toBe("mexico");
  });

  it("encuentra la ciudad por slug o por id sin distinguir mayúsculas", () => {
    expect(ciudadDesdeUrl(ciudades, "?ciudad=sonora")?.id).toBe("HERMOSIL");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=baja-california-sur")?.id).toBe("LAPAZ");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=hermosil")?.id).toBe("HERMOSIL");
    expect(ciudadDesdeUrl(ciudades, "?ciudad=HERMOSIL")?.id).toBe("HERMOSIL");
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
  });
});
