import { describe, expect, it } from "vitest";
import {
  construirIndiceEdificios,
  edificioDelante,
  edificioEnRayo,
  edificioMasCercano,
  muestrearCajaEtiqueta,
  muestrearInsignia,
  rayoAlcanzaTerreno,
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

  it("muestrea la insignia centrada incluyendo tallo y punto", () => {
    const muestras = muestrearInsignia(100, 200, 80, 20);
    expect(muestras.length).toBeGreaterThanOrEqual(12);
    expect(Math.min(...muestras.map(([x]) => x))).toBe(60);
    expect(Math.max(...muestras.map(([x]) => x))).toBe(140);
    expect(Math.min(...muestras.map(([, y]) => y))).toBe(168);
    expect(Math.max(...muestras.map(([, y]) => y))).toBe(204);
  });

  it("detecta edificios en cualquier punto del rayo, aunque estén detrás del ancla", () => {
    const indice = construirIndiceEdificios(cajas([60, -5, 0, 70, 5, 10]), 20)!;
    expect(edificioEnRayo(indice, [0, 0, 5], [1, 0, 0])).toBe(true);
    expect(edificioEnRayo(indice, [0, 0, 5], [0, 1, 0])).toBe(false);
    expect(edificioEnRayo(indice, [0, 0, 5], [1, 0, -1])).toBe(false);
    expect(edificioEnRayo(indice, [80, 0, 5], [1, 0, 0])).toBe(false);
  });

  it("elige el edificio más cercano aunque las cajas no estén ordenadas por distancia", () => {
    const lejano = [60, -5, 0, 70, 5, 10];
    const cercano = [10, -5, 0, 20, 5, 10];
    const indice = construirIndiceEdificios(cajas(lejano, cercano), 20)!;
    expect(edificioMasCercano(indice, [0, 0, 5], [1, 0, 0])).toBe(1);
    expect(edificioMasCercano(indice, [50, 0, 5], [-1, 0, 0])).toBe(1);
    expect(edificioMasCercano(indice, [200, 0, 5], [1, 0, 0])).toBeNull();
    expect(edificioMasCercano(indice, [15, 0, 20], [0, 0, -1])).toBe(1);
  });

  it("muestrea toda la caja rotada de la etiqueta", () => {
    const sinRotar = muestrearCajaEtiqueta(100, 200, 60, 15, 0);
    expect(sinRotar).toHaveLength(9);
    expect(Math.min(...sinRotar.map(([x]) => x))).toBe(100);
    expect(Math.max(...sinRotar.map(([x]) => x))).toBe(160);
    expect(Math.min(...sinRotar.map(([, y]) => y))).toBe(185);
    expect(Math.max(...sinRotar.map(([, y]) => y))).toBe(200);

    const rot = 30;
    const rotadas = muestrearCajaEtiqueta(100, 200, 120, 12, rot);
    expect(rotadas.length).toBe(15);
    const rad = (rot * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    for (const [sx, sy] of rotadas) {
      const dx = sx - 100;
      const dy = sy - 200;
      const u = dx * cos + dy * sin;
      const v = -dx * sin + dy * cos;
      expect(u).toBeGreaterThanOrEqual(-0.001);
      expect(u).toBeLessThanOrEqual(120.001);
      expect(v).toBeGreaterThanOrEqual(-12.001);
      expect(v).toBeLessThanOrEqual(0.001);
    }
  });

  it("detecta si un rayo de muestra alcanza el terreno o queda en el cielo", () => {
    const limites = { minX: -100, maxX: 100, minY: -100, maxY: 100, minZ: 0, maxZ: 20 };
    const plano = () => 5;
    const colina = () => 35;
    expect(rayoAlcanzaTerreno([0, 0, 30], [0, 0, -1], plano, limites)).toBe(true);
    expect(rayoAlcanzaTerreno([0, 0, 30], [0, 0, 1], plano, limites)).toBe(false);
    expect(rayoAlcanzaTerreno([0, 0, 30], [1, 0, 0], plano, limites)).toBe(false);
    expect(rayoAlcanzaTerreno([0, 0, 30], [1, 0, 0], colina, { ...limites, maxZ: 50 })).toBe(true);
    expect(rayoAlcanzaTerreno([200, 0, 30], [-1, 0, -0.5], plano, limites)).toBe(true);
    expect(rayoAlcanzaTerreno([200, 0, 30], [1, 0, -0.5], plano, limites)).toBe(false);
  });
});
