import { describe, expect, it } from "vitest";
import { construirPrismasManzanas } from "./prismas";
import type { Feature, FeatureCollection } from "./tipos";

const origen: [number, number] = [-102.3, 21.88];

function cuadrado(dLon: number, dLat: number, capa = "012"): Feature {
  const [lon, lat] = origen;
  return {
    type: "Feature",
    properties: { layer: capa },
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [lon, lat],
          [lon + dLon, lat],
          [lon + dLon, lat + dLat],
          [lon, lat + dLat],
          [lon, lat],
        ],
      ],
    },
  };
}

describe("construirPrismasManzanas", () => {
  it("ignora capas distintas de 012 y geometrías no poligonales", () => {
    const otraCapa = cuadrado(0.001, 0.001, "100");
    const punto: Feature = {
      type: "Feature",
      properties: { layer: "012" },
      geometry: { type: "Point", coordinates: [origen[0], origen[1]] },
    };
    const datos = construirPrismasManzanas([otraCapa, punto], { origen, exageracion: 1 });
    expect(datos.cantidadManzanas).toBe(0);
    expect(datos.positions.length).toBe(0);
    expect(datos.alturaMin).toBe(0);
    expect(datos.alturaMax).toBe(0);
  });

  it("construye tapas y paredes con altura uniforme y exageración", () => {
    const feature = cuadrado(0.001, 0.001);
    const datos = construirPrismasManzanas([feature], { origen, exageracion: 1 });
    expect(datos.cantidadManzanas).toBe(1);
    expect(datos.positions.length).toBeGreaterThan(0);
    expect(datos.positions.length).toBe(datos.normals.length);
    expect(datos.positions.length).toBe(datos.colors.length);
    expect(datos.positions.length % 9).toBe(0);
    expect(Array.from(datos.positions).every(Number.isFinite)).toBe(true);

    let zMax = 0;
    for (let i = 2; i < datos.positions.length; i += 3) {
      zMax = Math.max(zMax, datos.positions[i]);
    }
    expect(zMax).toBeCloseTo(datos.alturaMax, 4);
    expect(datos.alturaMin).toBe(datos.alturaMax);
    expect(zMax).toBeGreaterThan(15);

    const exagerado = construirPrismasManzanas([feature], { origen, exageracion: 1.5 });
    expect(exagerado.alturaMax).toBeCloseTo(datos.alturaMax * 1.5, 5);
  });

  it("soporta MultiPolygon y cuenta cada manzana", () => {
    const [lon, lat] = origen;
    const multi: Feature = {
      type: "Feature",
      properties: { layer: "012" },
      geometry: {
        type: "MultiPolygon",
        coordinates: [
          [[[lon, lat], [lon + 0.0005, lat], [lon + 0.0005, lat + 0.0005], [lon, lat + 0.0005], [lon, lat]]],
          [[[lon + 0.002, lat], [lon + 0.0025, lat], [lon + 0.0025, lat + 0.0005], [lon + 0.002, lat + 0.0005], [lon + 0.002, lat]]],
        ],
      },
    };
    const datos = construirPrismasManzanas([multi], { origen, exageracion: 1 });
    expect(datos.cantidadManzanas).toBe(2);
    expect(datos.alturaMin).toBe(datos.alturaMax);

    const chica = cuadrado(0.0005, 0.0005);
    const grande = cuadrado(0.003, 0.003);
    const mixto = construirPrismasManzanas([chica, grande], { origen, exageracion: 1 });
    expect(mixto.cantidadManzanas).toBe(2);
    expect(mixto.alturaMin).toBe(mixto.alturaMax);
  });

  it("no produce NaN con un feature collection vacío", () => {
    const vacio: FeatureCollection = { type: "FeatureCollection", features: [] };
    const datos = construirPrismasManzanas(vacio.features, { origen, exageracion: 1.5 });
    expect(datos.cantidadManzanas).toBe(0);
    expect(datos.origenMercator[0]).toBeCloseTo(0.2158, 3);
    expect(datos.escalaMercator).toBeGreaterThan(0);
  });
});
