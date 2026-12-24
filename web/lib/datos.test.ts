import { describe, expect, it } from "vitest";
import { esHillshadeMeta, esTerrenoDem } from "./datos";

describe("validación de datos", () => {
  it("rechaza el hillshade del esquema anterior sin variantes", () => {
    expect(
      esHillshadeMeta({
        url: "hillshade.webp",
        bounds: [
          [21.76, -102.4],
          [21.99, -102.18],
        ],
        fuente: "Copernicus DEM GLO-30 (ESA)",
      }),
    ).toBe(false);
    expect(esHillshadeMeta(null)).toBe(false);
    expect(
      esHillshadeMeta({
        bounds: [
          [21.76, -102.4],
          [21.99, -102.18],
        ],
        fuente: "Copernicus DEM GLO-30 (ESA)",
        variantes: [
          { factor: 0, url: null },
          { factor: 1, url: "hillshade.webp" },
        ],
      }),
    ).toBe(true);
  });

  it("valida el terreno 3D", () => {
    expect(
      esTerrenoDem({
        fuente: "Copernicus",
        bounds: [
          [21.76, -102.4],
          [21.99, -102.18],
        ],
        ancho: 2,
        alto: 2,
        elevacionBase: 1868,
        elevaciones: [1800, 1801, 1802, 1803],
      }),
    ).toBe(true);
    expect(esTerrenoDem({ ancho: 2 })).toBe(false);
    expect(esTerrenoDem({ ancho: 2, alto: 2, elevacionBase: 1, elevaciones: "x" })).toBe(false);
  });
});
