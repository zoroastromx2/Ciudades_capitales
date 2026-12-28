import { describe, expect, it } from "vitest";
import type { EntradaBusqueda } from "./busqueda";
import { construirParadasTour } from "./recorrido";
import type { Meta } from "./tipos";

const meta: Meta = {
  ciudad: "Aguascalientes",
  localidad: "AGUASCA",
  crs_origen: "EPSG:6372",
  bounds: [
    [21.85, -102.32],
    [21.92, -102.25],
  ],
  cortes: [],
  capas: [],
};

const corte = {
  corte: "09",
  anio: "1993",
  titulo: "Aguascalientes 1993",
  capas: [],
  stats: {},
};

describe("recorrido guiado 3D", () => {
  it("genera paradas distintas priorizando hitos del corte", () => {
    const busqueda: EntradaBusqueda[] = [
      ["Plaza Patria", "09", "1993", "503", -102.295, 21.881, 10],
      ["Muy Cerca", "09", "1993", "503", -102.2955, 21.8812, 9],
      ["Estación", "09", "1993", "503", -102.27, 21.89, 8],
      ["Otro Corte", "01", "1575", "503", -102.29, 21.88, 100],
    ];
    const paradas = construirParadasTour(meta, corte, busqueda);
    expect(paradas.length).toBe(4);
    expect(paradas[0].id).toBe("general");
    expect(paradas[1].titulo).toBe("Plaza Patria");
    expect(paradas[2].titulo).toBe("Estación");
    expect(paradas[3].id).toBe("horizonte");
  });

  it("usa parada central de respaldo cuando no hay hitos en búsqueda", () => {
    const paradas = construirParadasTour(meta, corte, []);
    expect(paradas.length).toBe(3);
    expect(paradas[1].id).toBe("centro");
    expect(paradas[1].pitch).toBeGreaterThan(40);
  });
});
