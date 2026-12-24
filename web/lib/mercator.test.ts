import { describe, expect, it } from "vitest";
import {
  ALTURA_UNIFORME_M,
  EXAGERACION_DEFECTO,
  areaAnilloM2,
  alturaVisualManzana,
  limitarExageracion,
  lonLatAMercator,
  metrosAMercator,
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

  it("acota la exageración y usa una altura uniforme", () => {
    expect(limitarExageracion(Number.NaN)).toBe(EXAGERACION_DEFECTO);
    expect(limitarExageracion(0.1)).toBe(0.3);
    expect(limitarExageracion(9)).toBe(1.5);
    expect(alturaVisualManzana()).toBeCloseTo(ALTURA_UNIFORME_M * EXAGERACION_DEFECTO, 5);
    expect(alturaVisualManzana(1)).toBe(ALTURA_UNIFORME_M);
    expect(alturaVisualManzana(0.1)).toBeCloseTo(ALTURA_UNIFORME_M * 0.3, 5);
    expect(alturaVisualManzana(1.5)).toBeCloseTo(ALTURA_UNIFORME_M * 1.5, 5);
    expect(alturaVisualManzana(9)).toBeCloseTo(ALTURA_UNIFORME_M * 1.5, 5);
  });

  it("escala metros a unidades Mercator de forma positiva y menor a 1", () => {
    const escala = metrosAMercator(21.88);
    expect(escala).toBeGreaterThan(0);
    expect(escala).toBeLessThan(1e-6);
  });
});
