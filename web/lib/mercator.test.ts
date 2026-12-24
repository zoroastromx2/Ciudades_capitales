import { describe, expect, it } from "vitest";
import {
  ALTURA_UNIFORME_M,
  EXAGERACION_DEFECTO,
  aMetrosLocales,
  areaAnilloM2,
  alturaVisualManzana,
  limitarExageracion,
  lonLatAMercator,
  metrosAMercator,
  metrosLocalesALonLat,
} from "./mercator";

describe("mercator", () => {
  it("proyecta el origen al centro", () => {
    expect(lonLatAMercator(0, 0)).toEqual([0.5, 0.5]);
  });

  it("proyecta Aguascalientes en el rango esperado", () => {
    const [x, y] = lonLatAMercator(-102.3, 21.88);
    expect(x).toBeGreaterThan(0.21);
    expect(x).toBeLessThan(0.22);
    expect(y).toBeGreaterThan(0.43);
    expect(y).toBeLessThan(0.44);
  });

  it("calcula área aproximada de un cuadrado de ~111 m por lado", () => {
    const origen: [number, number] = [-102.3, 21.88];
    const dLon = 111 / (111320 * Math.cos((origen[1] * Math.PI) / 180));
    const dLat = 111 / 110540;
    const anillo: [number, number][] = [
      [origen[0], origen[1]],
      [origen[0] + dLon, origen[1]],
      [origen[0] + dLon, origen[1] + dLat],
      [origen[0], origen[1] + dLat],
    ];
    const area = areaAnilloM2(anillo, origen);
    expect(area).toBeGreaterThan(12000);
    expect(area).toBeLessThan(12500);
  });

  it("convierte metros locales de vuelta a lon/lat", () => {
    const origen: [number, number] = [-102.3, 21.88];
    const [x, y] = aMetrosLocales(-102.29, 21.89, origen);
    const [lon, lat] = metrosLocalesALonLat(x, y, origen);
    expect(lon).toBeCloseTo(-102.29, 9);
    expect(lat).toBeCloseTo(21.89, 9);
  });

  it("acota la exageración entre 0 y 0.5 y usa una altura uniforme", () => {
    expect(limitarExageracion(Number.NaN)).toBe(EXAGERACION_DEFECTO);
    expect(limitarExageracion(-1)).toBe(0);
    expect(limitarExageracion(0.05)).toBeCloseTo(0.05, 10);
    expect(limitarExageracion(0.25)).toBeCloseTo(0.25, 10);
    expect(limitarExageracion(0.5)).toBe(0.5);
    expect(limitarExageracion(9)).toBe(0.5);
    expect(alturaVisualManzana()).toBeCloseTo(ALTURA_UNIFORME_M * EXAGERACION_DEFECTO, 5);
    expect(alturaVisualManzana(0)).toBe(0);
    expect(alturaVisualManzana(0.05)).toBeCloseTo(7.5, 5);
    expect(alturaVisualManzana(0.25)).toBeCloseTo(37.5, 5);
    expect(alturaVisualManzana(0.5)).toBeCloseTo(75, 5);
    expect(alturaVisualManzana(9)).toBeCloseTo(75, 5);
  });

  it("escala metros a unidades Mercator de forma positiva y menor a 1", () => {
    const escala = metrosAMercator(21.88);
    expect(escala).toBeGreaterThan(0);
    expect(escala).toBeLessThan(1e-6);
  });
});
