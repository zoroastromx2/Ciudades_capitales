import { describe, expect, it } from "vitest";
import {
  construirIndiceEdificios,
  edificioDelante,
  rayoIntersecaCaja,
  recorrerCeldasSegmento,
  terrenoOcluye,
} from "./oclusion";

function cajas(...cajas: number[][]): Float32Array {
  return new Float32Array(cajas.flat());
}

describe("oclusión de etiquetas", () => {
  it("intersecta cajas y devuelve la distancia de entrada", () => {
    expect(rayoIntersecaCaja(0, 0, 5, 1, 0, 0, 10, -5, 0, 20, 5, 10)).toBeCloseTo(10, 6);
    expect(rayoIntersecaCaja(0, 0, 5, 1, 0, 0, 10, 20, 0, 20, 30, 10)).toBeNull();
    expect(rayoIntersecaCaja(50, 0, 5, 1, 0, 0, 10, -5, 0, 20, 5, 10)).toBeNull();
    expect(rayoIntersecaCaja(0, 0, 20, 1, 0, 0, 10, -5, 0, 20, 5, 10)).toBeNull();
  });

  it("oculta etiquetas con un edificio delante y respeta el orden", () => {
    const indice = construirIndiceEdificios(
      cajas([10, -5, 0, 20, 5, 10], [60, -5, 0, 70, 5, 10]),
      20,
    )!;
    const origen: [number, number, number] = [0, 0, 5];
    const dir: [number, number, number] = [1, 0, 0];
    expect(edificioDelante(indice, origen, dir, 50)).toBe(true);
    expect(edificioDelante(indice, origen, dir, 5)).toBe(false);
    expect(edificioDelante(indice, origen, dir, 80)).toBe(true);
    expect(edificioDelante(indice, origen, dir, 100)).toBe(true);
    const dirFuera: [number, number, number] = [1, 10, 0];
    expect(edificioDelante(indice, origen, dirFuera, 50)).toBe(false);
  });

  it("el índice espacial coincide con el recorrido completo de cajas", () => {
    const datos = cajas(
      [0, 0, 0, 30, 30, 10],
      [120, -20, 0, 150, 10, 12],
      [-80, 60, 0, -60, 90, 15],
      [40, 40, 0, 45, 45, 20],
    );
    const indice = construirIndiceEdificios(datos, 25)!;
    const casos: { origen: [number, number, number]; dir: [number, number, number]; t: number }[] = [
      { origen: [-20, 0, 5], dir: [1, 0, 0], t: 200 },
      { origen: [-100, -100, 5], dir: [1, 1, 0], t: 300 },
      { origen: [100, 50, 5], dir: [-1, -1, 0], t: 150 },
      { origen: [0, 0, 5], dir: [0.8, 0.6, 0], t: 150 },
      { origen: [-50, -50, 5], dir: [1, 1, 0], t: 70 },
    ];
    for (const { origen, dir, t } of casos) {
      const [ox, oy, oz] = origen;
      const largo = Math.hypot(dir[0], dir[1], dir[2]) || 1;
      const nd: [number, number, number] = [dir[0] / largo, dir[1] / largo, dir[2] / largo];
      let esperado = false;
      for (let i = 0; i < datos.length / 6 && !esperado; i++) {
        const k = i * 6;
        const hit = rayoIntersecaCaja(
          ox, oy, oz,
          nd[0], nd[1], nd[2],
          datos[k], datos[k + 1], datos[k + 2],
          datos[k + 3], datos[k + 4], datos[k + 5],
        );
        if (hit !== null && hit < t - 0.5) esperado = true;
      }
      expect(edificioDelante(indice, origen, nd, t), `${origen} -> ${dir}`).toBe(esperado);
    }
  });

  it("recorre las celdas del segmento sin salir del rango", () => {
    const celdas: string[] = [];
    recorrerCeldasSegmento(5, 5, 45, 5, 20, (cx, cy) => celdas.push(`${cx},${cy}`));
    expect(celdas).toEqual(["0,0", "1,0", "2,0"]);
    const diagonal: string[] = [];
    recorrerCeldasSegmento(5, 5, 45, 45, 20, (cx, cy) => diagonal.push(`${cx},${cy}`));
    expect(diagonal).toContain("0,0");
    expect(diagonal).toContain("2,2");
  });

  it("oculta etiquetas detrás de una elevación del terreno", () => {
    const origen: [number, number, number] = [0, 0, 10];
    const dir: [number, number, number] = [1, 0, 0];
    expect(terrenoOcluye(origen, dir, 100, () => 0)).toBe(false);
    expect(terrenoOcluye(origen, dir, 100, () => 15)).toBe(true);
    expect(terrenoOcluye(origen, dir, 100, (x) => (x > 40 && x < 60 ? 20 : 0))).toBe(true);
    expect(terrenoOcluye(origen, dir, 100, (x) => (x > 40 && x < 60 ? 5 : 0))).toBe(false);
  });
});
