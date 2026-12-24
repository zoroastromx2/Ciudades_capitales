import { describe, expect, it } from "vitest";
import {
  cajaEtiqueta,
  colocarEtiquetas,
  construirEtiquetas,
  normalizarRotacion,
  prioridadEtiqueta,
  seTraslapan,
  tamanoEtiqueta,
} from "./etiquetas";
import type { CapaMeta, Feature, FeatureProperties } from "./tipos";

const origen: [number, number] = [-102.3, 21.88];
const capaRio: CapaMeta = { layer: "101", nombre: "Río", color: "5" };
const capaTemplo: CapaMeta = { layer: "3A0", nombre: "Templo", color: "3" };

function punto(lon: number, lat: number, props: FeatureProperties): Feature {
  return {
    type: "Feature",
    properties: props,
    geometry: { type: "Point", coordinates: [lon, lat] },
  };
}

describe("etiquetas", () => {
  it("normaliza la rotación para que el texto no quede de cabeza", () => {
    expect(normalizarRotacion(0)).toBe(0);
    expect(normalizarRotacion(180)).toBe(0);
    expect(normalizarRotacion(90)).toBe(-90);
    expect(normalizarRotacion(100)).toBe(80);
    expect(normalizarRotacion(270)).toBe(-270);
    expect(normalizarRotacion(-90)).toBe(-270);
    expect(normalizarRotacion(undefined)).toBe(0);
  });

  it("escala el tamaño con el zoom y topa la altura en 18", () => {
    expect(tamanoEtiqueta(7, 12, 12)).toBe(7);
    expect(tamanoEtiqueta(40, 12, 12)).toBe(18);
    expect(tamanoEtiqueta(7, 11, 12)).toBeCloseTo(3.5, 6);
    expect(tamanoEtiqueta(7, 15, 12)).toBe(7);
  });

  it("calcula la prioridad por altura y color de capa", () => {
    expect(prioridadEtiqueta(7, "7")).toBe(70);
    expect(prioridadEtiqueta(7, "3")).toBe(73);
    expect(prioridadEtiqueta(7, "35")).toBe(71);
    expect(prioridadEtiqueta(12, "6")).toBe(123);
  });

  it("detecta traslapes de cajas rotadas y coloca etiquetas por prioridad", () => {
    const a = cajaEtiqueta(0, 0, 20, 10, 0);
    const b = cajaEtiqueta(5, -2, 20, 10, 0);
    const c = cajaEtiqueta(100, 0, 20, 10, 0);
    expect(seTraslapan(a, b, 0)).toBe(true);
    expect(seTraslapan(a, c, 0)).toBe(false);
    const visibles = colocarEtiquetas([
      { prioridad: 70, texto: "BAJA", caja: b },
      { prioridad: 80, texto: "ALTA", caja: a },
      { prioridad: 90, texto: "LIBRE", caja: c },
      { prioridad: 99, texto: "NULL", caja: null },
    ]);
    expect(visibles).toEqual([false, true, true, false]);
  });

  it("construye etiquetas solo de capas visibles y las apoya en la elevación", () => {
    const capas = new Map<string, CapaMeta>([
      ["101", capaRio],
      ["3A0", capaTemplo],
    ]);
    const features: Feature[] = [
      punto(origen[0] + 0.001, origen[1], {
        layer: "101",
        tabla: "B",
        etiqueta: "RIO SAN PEDRO",
        altura: 7,
        angulo: 100,
      }),
      punto(origen[0], origen[1], { layer: "3A0", etiqueta: "CATEDRAL" }),
      {
        type: "Feature",
        properties: { layer: "101" },
        geometry: { type: "LineString", coordinates: [origen, [origen[0] + 0.001, origen[1]]] },
      },
    ];
    const etiquetas = construirEtiquetas(features, {
      origen,
      capasVisibles: new Set(["101"]),
      capasPorLayer: capas,
      elevacion: () => 20,
    });
    expect(etiquetas).toHaveLength(1);
    expect(etiquetas[0].texto).toBe("RIO SAN PEDRO");
    expect(etiquetas[0].localX).toBeGreaterThan(50);
    expect(etiquetas[0].localY).toBeCloseTo(0, 5);
    expect(etiquetas[0].z).toBeCloseTo(21.5, 5);
    expect(etiquetas[0].color).toBe("#1d5e83");
    expect(etiquetas[0].rotacion).toBe(80);
    expect(etiquetas[0].prioridad).toBe(73);
  });
});
