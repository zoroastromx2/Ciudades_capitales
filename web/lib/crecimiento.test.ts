import { describe, expect, it } from "vitest";
import {
  calcularDeltaEntreCortes,
  calcularSerieCrecimiento,
  formatearSigno,
} from "./crecimiento";
import type { CorteMeta } from "./tipos";

const cortes: CorteMeta[] = [
  {
    corte: "01",
    anio: "1850",
    titulo: "Traza inicial",
    capas: [],
    stats: {
      "012": { n: 20, n_pol: 20, n_line: 0, n_point: 0, area_ha: 50 },
    },
  },
  {
    corte: "02",
    anio: "1900",
    titulo: "Expansión",
    capas: [],
    stats: {
      "012": { n: 55, n_pol: 55, n_line: 0, n_point: 0, area_ha: 125 },
    },
  },
  {
    corte: "03",
    anio: "1950",
    titulo: "Crecimiento",
    capas: [],
    stats: {
      "012": { n: 45, n_pol: 45, n_line: 0, n_point: 0, area_ha: 100 },
    },
  },
];

describe("crecimiento histórico", () => {
  it("calcula deltas respecto al corte previo", () => {
    const serie = calcularSerieCrecimiento(cortes);
    expect(serie).toHaveLength(3);
    expect(serie[0].deltaManzanas).toBeNull();
    expect(serie[0].pctArea).toBeNull();

    expect(serie[1].deltaManzanas).toBe(35);
    expect(serie[1].deltaHa).toBe(75);
    expect(serie[1].pctArea).toBe(150);
    expect(serie[1].anioAnterior).toBe("1850");

    expect(serie[2].deltaManzanas).toBe(-10);
    expect(serie[2].deltaHa).toBe(-25);
    expect(serie[2].pctArea).toBe(-20);
  });

  it("calcula delta entre dos cortes arbitrarios", () => {
    const delta = calcularDeltaEntreCortes(cortes[2], cortes[0]);
    expect(delta.deltaManzanas).toBe(25);
    expect(delta.deltaHa).toBe(50);
    expect(delta.pctArea).toBe(100);
  });

  it("formatea números con signo explícito", () => {
    expect(formatearSigno(12)).toBe("+12");
    expect(formatearSigno(-5.5, 1)).toBe("−5.5");
    expect(formatearSigno(0)).toBe("0");
  });
});
