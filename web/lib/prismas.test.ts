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
    const datos = construirPrismasManzanas([otraCapa, punto], { origen, exageracion: 0.5 });
    expect(datos.cantidadManzanas).toBe(0);
    expect(datos.positions.length).toBe(0);
    expect(datos.alturaMin).toBe(0);
    expect(datos.alturaMax).toBe(0);
  });

  it("construye tapas y paredes con altura uniforme y exageración", () => {
    const feature = cuadrado(0.001, 0.001);
    const datos = construirPrismasManzanas([feature], { origen, exageracion: 0.5 });
    expect(datos.cantidadManzanas).toBe(1);
    expect(datos.positions.length).toBeGreaterThan(0);
    expect(datos.positions.length).toBe(datos.normals.length);
    expect(datos.positions.length).toBe(datos.colors.length);
    expect(datos.positions.length % 9).toBe(0);
    expect(Array.from(datos.positions).every(Number.isFinite)).toBe(true);
    for (let i = 0; i < datos.colors.length; i += 3) {
      expect(datos.colors[i]).toBeCloseTo(datos.colors[0], 6);
      expect(datos.colors[i + 1]).toBeCloseTo(datos.colors[0], 6);
      expect(datos.colors[i + 2]).toBeCloseTo(datos.colors[0], 6);
    }

    let zMax = 0;
    for (let i = 2; i < datos.positions.length; i += 3) {
      zMax = Math.max(zMax, datos.positions[i]);
    }
    expect(datos.alturaMax).toBeCloseTo(75, 4);
    expect(zMax).toBeCloseTo(datos.alturaMax, 4);
    expect(datos.alturaMin).toBe(datos.alturaMax);

    const media = construirPrismasManzanas([feature], { origen, exageracion: 0.25 });
    expect(media.alturaMax).toBeCloseTo(37.5, 5);
  });

  it("con exageración 0 solo genera tapas planas sin paredes", () => {
    const feature = cuadrado(0.001, 0.001);
    const conAltura = construirPrismasManzanas([feature], { origen, exageracion: 0.5 });
    const plano = construirPrismasManzanas([feature], { origen, exageracion: 0 });
    expect(plano.cantidadManzanas).toBe(1);
    expect(plano.alturaMin).toBe(0);
    expect(plano.alturaMax).toBe(0);
    expect(plano.positions.length).toBeGreaterThan(0);
    expect(plano.positions.length).toBeLessThan(conAltura.positions.length);
    for (let i = 0; i < plano.positions.length; i += 3) {
      expect(plano.positions[i + 2]).toBe(0);
      expect(plano.normals[i + 2]).toBe(1);
    }
  });

  it("apoya la manzana sobre la cota base del terreno en su centro", () => {
    const feature = cuadrado(0.001, 0.001);
    let centroRecibido: [number, number] | null = null;
    const datos = construirPrismasManzanas([feature], {
      origen,
      exageracion: 0.5,
      elevacionBase: (lon, lat) => {
        centroRecibido = [lon, lat];
        return 25;
      },
    });
    expect(centroRecibido).not.toBeNull();
    expect(centroRecibido![0]).toBeCloseTo(origen[0] + 0.0005, 7);
    expect(centroRecibido![1]).toBeCloseTo(origen[1] + 0.0005, 7);
    let zMin = Infinity;
    let zMax = -Infinity;
    for (let i = 2; i < datos.positions.length; i += 3) {
      zMin = Math.min(zMin, datos.positions[i]);
      zMax = Math.max(zMax, datos.positions[i]);
    }
    expect(zMin).toBeCloseTo(25, 4);
    expect(zMax).toBeCloseTo(100, 4);

    const plano = construirPrismasManzanas([feature], {
      origen,
      exageracion: 0,
      elevacionBase: () => 25,
    });
    for (let i = 2; i < plano.positions.length; i += 3) {
      expect(plano.positions[i]).toBeCloseTo(25, 4);
    }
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
    const datos = construirPrismasManzanas([multi], { origen, exageracion: 0.5 });
    expect(datos.cantidadManzanas).toBe(2);
    expect(datos.alturaMin).toBe(datos.alturaMax);

    const chica = cuadrado(0.0005, 0.0005);
    const grande = cuadrado(0.003, 0.003);
    const mixto = construirPrismasManzanas([chica, grande], { origen, exageracion: 0.5 });
    expect(mixto.cantidadManzanas).toBe(2);
    expect(mixto.alturaMin).toBe(mixto.alturaMax);
  });

  it("no produce NaN con un feature collection vacío", () => {
    const vacio: FeatureCollection = { type: "FeatureCollection", features: [] };
    const datos = construirPrismasManzanas(vacio.features, { origen, exageracion: 0.5 });
    expect(datos.cantidadManzanas).toBe(0);
    expect(datos.origenMercator[0]).toBeCloseTo(0.2158, 3);
    expect(datos.escalaMercator).toBeGreaterThan(0);
  });
});
