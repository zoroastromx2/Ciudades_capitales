import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cargarHillshade,
  cargarTerreno,
  esCiudades,
  esFeatureCollection,
  esHillshadeMeta,
  esMeta,
  esTerrenoDem,
} from "./datos";

describe("validación de datos", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("propaga fallos reales de relieve/terreno y respeta abortos", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 404 })));
    await expect(cargarHillshade("AGUASCA")).rejects.toThrow("HTTP 404");
    await expect(cargarTerreno("AGUASCA")).rejects.toThrow("HTTP 404");

    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new DOMException("abortado", "AbortError");
      }),
    );
    await expect(cargarHillshade("AGUASCA", controller.signal)).resolves.toBeNull();
    await expect(cargarTerreno("AGUASCA", controller.signal)).resolves.toBeNull();
  });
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
        elevaciones: [1800, 1801],
      }),
    ).toBe(false);
    expect(
      esTerrenoDem({
        fuente: "Copernicus",
        bounds: [
          [21.99, -102.4],
          [21.76, -102.18],
        ],
        ancho: 2,
        alto: 2,
        elevacionBase: 1868,
        elevaciones: [1800, 1801, 1802, 1803],
      }),
    ).toBe(false);
    expect(
      esHillshadeMeta({
        fuente: "Copernicus DEM GLO-30 (ESA)",
        bounds: [
          [21.76, -102.4],
          [21.99, -102.18],
        ],
        variantes: [],
      }),
    ).toBe(false);
    expect(
      esHillshadeMeta({
        fuente: "Copernicus DEM GLO-30 (ESA)",
        bounds: [
          [21.76, -102.4],
          [21.99, -102.18],
        ],
        variantes: [{ factor: 0, url: null }],
      }),
    ).toBe(false);
  });

  it("valida meta y colecciones de features", () => {
    const corte = {
      corte: "01",
      anio: "1575",
      titulo: "Villa de la Asunción",
      capas: [{ layer: "012", nombre: "Manzana", color: "7" }],
      stats: {},
    };
    const meta = {
      ciudad: "Aguascalientes",
      localidad: "AGUASCA",
      crs_origen: "EPSG:32613",
      bounds: [
        [21.8, -102.4],
        [22, -102.2],
      ],
      cortes: [corte],
      capas: [],
    };
    expect(esMeta(meta)).toBe(true);
    expect(esMeta({ ...meta, cortes: [] })).toBe(false);
    expect(esMeta({ ...meta, cortes: [{ ...corte, capas: "x" }] })).toBe(false);
    expect(esMeta({ ...meta, bounds: [[], []] })).toBe(false);
    expect(esMeta({ ...meta, bounds: [[21.8, "x"], [22, -102.2]] })).toBe(false);
    expect(esMeta({ ...meta, bounds: [[22, -102.4], [21.8, -102.2]] })).toBe(false);
    expect(esMeta({ ...meta, cortes: [{ ...corte, titulo: {} }] })).toBe(false);
    expect(esMeta({ ...meta, cortes: [{ ...corte, stats: { "012": { n: "x" } } }] })).toBe(false);
    expect(esMeta({ ...meta, crs_origen: 123 })).toBe(false);
    expect(esMeta(null)).toBe(false);

    const feature = {
      type: "Feature",
      properties: { layer: "012" },
      geometry: { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] },
    };
    expect(esFeatureCollection({ type: "FeatureCollection", features: [feature] })).toBe(true);
    expect(esFeatureCollection({ type: "FeatureCollection" })).toBe(false);
    expect(esFeatureCollection({ type: "FeatureCollection", features: [{ properties: {} }] })).toBe(false);
    expect(esFeatureCollection({ type: "FeatureCollection", features: [null] })).toBe(false);
    expect(
      esFeatureCollection({
        type: "FeatureCollection",
        features: [{ ...feature, geometry: { type: "Polygon", coordinates: null } }],
      }),
    ).toBe(false);
    expect(
      esFeatureCollection({
        type: "FeatureCollection",
        features: [{ ...feature, geometry: { type: "Polygon", coordinates: [[[0, "x"], [1, 0]]] } }],
      }),
    ).toBe(false);
    expect(
      esFeatureCollection({
        type: "FeatureCollection",
        features: [{ ...feature, geometry: { type: "Point", coordinates: [[0, 0]] } }],
      }),
    ).toBe(false);
  });

  it("valida el índice de ciudades", () => {
    expect(
      esCiudades([
        { id: "AGUASCA", nombre: "Aguascalientes" },
        { id: "MEXICALI", nombre: "Baja California" },
        { id: "CDMX", nombre: "Ciudad de México", slug: "cdmx" },
        { id: "HERMOSIL", nombre: "Hermosillo", aliases: ["sonora"] },
      ]),
    ).toBe(true);
    expect(esCiudades([])).toBe(false);
    expect(esCiudades([{ id: "AGUASCA" }])).toBe(false);
    expect(
      esCiudades([
        { id: "AGUASCA", nombre: "Aguascalientes" },
        { id: "AGUASCA", nombre: "Otra" },
      ]),
    ).toBe(false);
    expect(esCiudades([{ id: "CDMX", nombre: "Ciudad de México", slug: "" }])).toBe(false);
    expect(esCiudades([{ id: "CDMX", nombre: "Ciudad de México", slug: 1 }])).toBe(false);
    expect(esCiudades([{ id: "HERMOSIL", nombre: "Hermosillo", aliases: [""] }])).toBe(false);
    expect(esCiudades([{ id: "HERMOSIL", nombre: "Hermosillo", aliases: "sonora" }])).toBe(false);
    expect(esCiudades("AGUASCA")).toBe(false);
  });
});
