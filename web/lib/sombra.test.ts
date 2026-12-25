import { describe, expect, it } from "vitest";
import { ControlSombra, INTERVALO_SOMBRA_MS, cuantizarCentroLuz } from "./sombra";

const sol = { x: -0.55, y: -0.55, z: 0.63 };

describe("sombra", () => {
  it("cuantiza el centro a la misma celda de luz", () => {
    const a = cuantizarCentroLuz({ x: 0, y: 0, z: 30 }, sol, 2000, 1024);
    const b = cuantizarCentroLuz({ x: 0.1, y: 0.05, z: 30 }, sol, 2000, 1024);
    expect(a.x).toBeCloseTo(b.x, 8);
    expect(a.y).toBeCloseTo(b.y, 8);
    expect(a.z).toBeCloseTo(b.z, 8);
    const c = cuantizarCentroLuz({ x: 5, y: 5, z: 30 }, sol, 2000, 1024);
    expect(Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z)).toBeGreaterThan(1);
  });

  it("marca actualizaciones diferidas durante movimiento y actualiza al soltar", () => {
    const control = new ControlSombra();
    expect(control.debeActualizar("celda-a", "contenido-1", 0, false)).toBe(true);
    expect(control.debeActualizar("celda-a", "contenido-1", 50, true)).toBe(false);
    expect(control.debeActualizar("celda-b", "contenido-1", 50, true)).toBe(false);
    expect(control.debeActualizar("celda-b", "contenido-1", 50, false)).toBe(true);
    expect(control.debeActualizar("celda-b", "contenido-2", 160, true)).toBe(true);
    expect(control.debeActualizar("celda-b", "contenido-2", 161, true)).toBe(false);
    expect(control.debeActualizar("celda-c", "contenido-2", 161, true)).toBe(false);
    expect(control.debeActualizar("celda-c", "contenido-2", 161 + INTERVALO_SOMBRA_MS + 1, true)).toBe(true);
  });

  it("permite reiniciar el control al recrear la capa", () => {
    const control = new ControlSombra();
    expect(control.debeActualizar("a", "1", 0, false)).toBe(true);
    control.reiniciar();
    expect(control.debeActualizar("a", "1", 0, false)).toBe(true);
  });
});
