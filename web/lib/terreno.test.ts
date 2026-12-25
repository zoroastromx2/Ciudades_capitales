import { describe, expect, it } from "vitest";
import { lonLatAMercator } from "./mercator";
import { FACTOR_RELIEVE_DEFECTO, construirTerreno, limitarFactorRelieve, muestrearElevacion } from "./terreno";
import type { TerrenoDem } from "./tipos";

const terreno: TerrenoDem = {
  fuente: "prueba",
  bounds: [
    [0, 0],
    [2, 2],
  ],
  ancho: 3,
  alto: 3,
  elevacionBase: 50,
  elevacionMin: 10,
  elevacionMax: 90,
  // filas de norte a sur
  elevaciones: [10, 20, 30, 40, 50, 60, 70, 80, 90],
};

describe("terreno", () => {
  it("acota el factor de relieve entre 0 y 2", () => {
    expect(limitarFactorRelieve(Number.NaN)).toBe(FACTOR_RELIEVE_DEFECTO);
    expect(limitarFactorRelieve(-1)).toBe(0);
    expect(limitarFactorRelieve(1.5)).toBe(1.5);
    expect(limitarFactorRelieve(9)).toBe(2);
  });

  it("muestrea el DEM bilinealmente en esquinas, centro y bordes", () => {
    expect(muestrearElevacion(terreno, 0, 2)).toBe(10);
    expect(muestrearElevacion(terreno, 2, 2)).toBe(30);
    expect(muestrearElevacion(terreno, 0, 0)).toBe(70);
    expect(muestrearElevacion(terreno, 2, 0)).toBe(90);
    expect(muestrearElevacion(terreno, 1, 1)).toBe(50);
    expect(muestrearElevacion(terreno, 0.5, 1.5)).toBeCloseTo(30, 10);
    expect(muestrearElevacion(terreno, -5, -5)).toBe(70);
    expect(muestrearElevacion(terreno, 5, 5)).toBe(30);
  });

  it("interpola con los mismos triángulos que la malla del terreno", () => {
    const celda: TerrenoDem = {
      fuente: "prueba",
      bounds: [
        [0, 0],
        [1, 1],
      ],
      ancho: 2,
      alto: 2,
      elevacionBase: 0,
      elevacionMin: 0,
      elevacionMax: 100,
      elevaciones: [0, 10, 20, 100],
    };
    // u=0.75, v=0.75: bilineal daría 61.875; el triángulo (b,d,c) da 57.5.
    expect(muestrearElevacion(celda, 0.75, 0.25)).toBeCloseTo(57.5, 10);
    // u=0.25, v=0.25: triángulo (a,b,c) = 0 + .25*10 + .25*20 = 7.5.
    expect(muestrearElevacion(celda, 0.25, 0.75)).toBeCloseTo(7.5, 10);
  });

  it("construye una malla con vértices, índices y UVs coherentes", () => {
    const origen: [number, number] = [1, 1];
    const datos = construirTerreno(terreno, origen);
    expect(datos.positions.length).toBe(3 * 3 * 3);
    expect(datos.uvs.length).toBe(3 * 3 * 2);
    expect(datos.indices.length).toBe(2 * 2 * 6);
    const [ox, oy] = lonLatAMercator(1, 1);
    expect(datos.origenMercator[0]).toBeCloseTo(ox, 10);
    expect(datos.origenMercator[1]).toBeCloseTo(oy, 10);
    expect(datos.escalaMercator).toBeGreaterThan(0);

    // Vértice 0: noroeste (lat 2, lon 0) relativo al origen [1, 1]
    expect(datos.positions[0]).toBeLessThan(0);
    expect(datos.positions[1]).toBeLessThan(0);
    expect(datos.positions[2]).toBe(-40);
    expect(datos.uvs[0]).toBe(0);
    expect(datos.uvs[1]).toBe(1);

    // Vértice central: índice 4 (fila 1, col 1), cota = elevacionBase
    expect(datos.positions[4 * 3 + 2]).toBe(0);
    expect(datos.uvs[4 * 2]).toBeCloseTo(0.5, 10);
    expect(datos.uvs[4 * 2 + 1]).toBeCloseTo(0.5, 10);

    // Vértice sureste: índice 8 (fila 2, col 2) -> z = 90 - 50
    expect(datos.positions[8 * 3 + 2]).toBe(40);
    expect(datos.uvs[8 * 2]).toBe(1);
    expect(datos.uvs[8 * 2 + 1]).toBe(0);

    expect(Math.max(...datos.indices)).toBe(8);
  });
});
