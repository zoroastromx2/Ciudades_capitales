import { describe, expect, it } from "vitest";
import { COLOR_MANZANA, colorLineaCapa, colorMuestraCapa, paletaCapa } from "./capas";

describe("capas", () => {
  it("resuelve la paleta por código de color con respaldo", () => {
    expect(paletaCapa("5").relleno).toBe("#63a4c9");
    expect(paletaCapa("inexistente").muestra).toBe("#8a8a84");
    expect(paletaCapa(undefined).linea).toBe("#666660");
  });

  it("usa gris sólido para manzanas y su color de muestra", () => {
    expect(COLOR_MANZANA).toBe("#737373");
    expect(colorMuestraCapa("012", "7")).toBe(COLOR_MANZANA);
    expect(colorMuestraCapa("100", "5")).toBe("#3f8fbd");
    expect(colorLineaCapa("012", "7")).toBe("#4f4f4f");
    expect(colorLineaCapa("100", "5")).toBe("#2f76a0");
  });
});
