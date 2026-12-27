import { describe, expect, it } from "vitest";
import { buscarEntradas, esBusqueda, normalizarBusqueda, type EntradaBusqueda } from "./busqueda";

const entradas: EntradaBusqueda[] = [
  ["Barrio del Encino", "09", "1993", "503", -102.3, 21.88, 15],
  ["Plaza de la Patria", "09", "1993", "35K", -102.29, 21.88, 30],
  ["Barrio de Triana", "01", "1575", "503", -102.31, 21.89, 15],
  ["Río San Pedro", "09", "1993", "101", -102.32, 21.9, 25],
];

describe("búsqueda histórica", () => {
  it("normaliza acentos, mayúsculas y espacios", () => {
    expect(normalizarBusqueda("  RÍO   San Pérez ")).toBe("rio san perez");
    expect(normalizarBusqueda("BARRIO DEL ENCINO")).toBe("barrio del encino");
  });

  it("encuentra sin distinguir acentos y ordena por coincidencia/prioridad", () => {
    expect(buscarEntradas(entradas, "rio")[0][0]).toBe("Río San Pedro");
    expect(buscarEntradas(entradas, "barrio").map((e) => e[0]).sort()).toEqual([
      "Barrio de Triana",
      "Barrio del Encino",
    ]);
    expect(buscarEntradas(entradas, "barrio del")[0][0]).toBe("Barrio del Encino");
    expect(buscarEntradas(entradas, "patria")[0][0]).toBe("Plaza de la Patria");
    expect(buscarEntradas(entradas, "barrio encino").map((e) => e[0])).toEqual(["Barrio del Encino"]);
  });

  it("respeta el límite y devuelve vacío sin consulta", () => {
    expect(buscarEntradas(entradas, "")).toEqual([]);
    expect(buscarEntradas(entradas, "   ")).toEqual([]);
    expect(buscarEntradas(entradas, "a", 1)).toHaveLength(1);
    expect(buscarEntradas(entradas, "inexistente")).toEqual([]);
  });

  it("valida entradas de buscar.json", () => {
    expect(esBusqueda(entradas)).toBe(true);
    expect(esBusqueda([])).toBe(true);
    expect(esBusqueda([["", "01", "1575", "100", -102, 21, 1]])).toBe(false);
    expect(esBusqueda([["Ok", "01", "1575", "100", "x", 21, 1]])).toBe(false);
    expect(esBusqueda("x")).toBe(false);
  });
});
