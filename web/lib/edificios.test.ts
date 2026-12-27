import { describe, expect, it } from "vitest";
import {
  ALTURA_PISO_M,
  ESTILOS_EPOCA,
  MARGEN_APOYO_M,
  PROFUNDIDAD_CIMENTACION_M,
  construirEdificiosSimulados,
  obtenerEpoca,
  type EpocaEdificios,
} from "./edificios";
import { aMetrosLocales } from "./mercator";
import type { Feature, FeatureCollection } from "./tipos";

const origen: [number, number] = [-102.3, 21.88];

function cuadrado(
  dLon: number,
  dLat: number,
  capa = "012",
  offsetLon = 0,
  offsetLat = 0,
  numId = 1,
): Feature {
  const [lon, lat] = [origen[0] + offsetLon, origen[1] + offsetLat];
  return {
    type: "Feature",
    properties: { layer: capa, num_id: numId },
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [lon, lat],
          [lon + dLon, lat],
          [lon + dLon, lat + dLat],
          [lon, lat + dLat],
          [lon, lat],
        ],
      ],
    },
  };
}

function opciones(anio: string | number, exageracion = 0.1, elevacionBase?: (lon: number, lat: number) => number) {
  return { origen, exageracion, anio, elevacionBase };
}

describe("edificios simulados", () => {
  it("clasifica las épocas por año", () => {
    expect(obtenerEpoca("1575")).toBe("colonial");
    expect(obtenerEpoca(1899)).toBe("colonial");
    expect(obtenerEpoca(1900)).toBe("tradicional");
    expect(obtenerEpoca(1959)).toBe("tradicional");
    expect(obtenerEpoca(1960)).toBe("moderno");
    expect(obtenerEpoca(1979)).toBe("moderno");
    expect(obtenerEpoca("1980")).toBe("contemporaneo");
    expect(obtenerEpoca(1993)).toBe("contemporaneo");
    expect(obtenerEpoca("desconocido")).toBe("colonial");
    expect(ESTILOS_EPOCA.colonial.maxPisos).toBeLessThan(ESTILOS_EPOCA.tradicional.maxPisos);
    expect(ESTILOS_EPOCA.tradicional.maxPisos).toBeLessThan(ESTILOS_EPOCA.moderno.maxPisos);
    expect(ESTILOS_EPOCA.moderno.maxPisos).toBeLessThan(ESTILOS_EPOCA.contemporaneo.maxPisos);
  });

  it("ignora capas distintas de 012 y geometrías no poligonales", () => {
    const otraCapa = cuadrado(0.001, 0.001, "100");
    const punto: Feature = {
      type: "Feature",
      properties: { layer: "012" },
      geometry: { type: "Point", coordinates: [origen[0], origen[1]] },
    };
    const datos = construirEdificiosSimulados([otraCapa, punto], opciones(1993), "test");
    expect(datos.cantidadManzanas).toBe(0);
    expect(datos.cantidadEdificios).toBe(0);
    expect(datos.cantidadTriangulos).toBe(0);
    expect(datos.positions.length).toBe(0);
    expect(datos.alturaMin).toBe(0);
    expect(datos.alturaMax).toBe(0);
    expect(datos.epoca).toBe("contemporaneo");
  });

  it("es determinista y cambia con la semilla", () => {
    const features = [cuadrado(0.001, 0.001, "012", 0, 0, 7)];
    const a = construirEdificiosSimulados(features, opciones(1993), "AGUASCA:1993");
    const b = construirEdificiosSimulados(features, opciones(1993), "AGUASCA:1993");
    const c = construirEdificiosSimulados(features, opciones(1993), "MEXICALI:1993");
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    expect(Array.from(a.colors)).toEqual(Array.from(b.colors));
    expect(Array.from(a.fachadas)).toEqual(Array.from(b.fachadas));
    expect(a.cantidadEdificios).toBe(b.cantidadEdificios);
    expect(Array.from(a.positions)).not.toEqual(Array.from(c.positions));
  });

  it("genera varios edificios dentro de la manzana, con colores variados", () => {
    const features = [
      cuadrado(0.001, 0.001, "012", 0, 0, 1),
      cuadrado(0.001, 0.001, "012", 0.002, 0, 2),
      cuadrado(0.001, 0.001, "012", 0.004, 0, 3),
    ];
    const datos = construirEdificiosSimulados(features, opciones(1993), "AGUASCA:1993");
    expect(datos.cantidadManzanas).toBe(3);
    expect(datos.cantidadEdificios).toBeGreaterThanOrEqual(6);
    expect(datos.cantidadEdificios).toBeLessThanOrEqual(9);
    expect(datos.cantidadTriangulos).toBe(datos.positions.length / 9);
    expect(datos.fachadas.length).toBe(datos.positions.length);
    expect(Array.from(datos.fachadas).every(Number.isFinite)).toBe(true);
    expect(Array.from(datos.fachadas).some((v) => v > 0)).toBe(true);
    expect(Array.from(datos.fachadas).some((v) => v === 0)).toBe(true);
    expect(datos.cajas.length).toBe(datos.cantidadEdificios * 6);
    expect(Array.from(datos.cajas).every(Number.isFinite)).toBe(true);
    expect(Array.from(datos.positions).every(Number.isFinite)).toBe(true);

    const [x0, y0] = aMetrosLocales(origen[0], origen[1], origen);
    const [x1] = aMetrosLocales(origen[0] + 0.005, origen[1], origen);
    const [, y1] = aMetrosLocales(origen[0], origen[1] + 0.001, origen);
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    const minY = Math.min(y0, y1);
    const maxY = Math.max(y0, y1);
    for (let i = 0; i < datos.positions.length; i += 3) {
      expect(datos.positions[i]).toBeGreaterThanOrEqual(minX - 0.01);
      expect(datos.positions[i]).toBeLessThanOrEqual(maxX + 0.01);
      expect(datos.positions[i + 1]).toBeGreaterThanOrEqual(minY - 0.01);
      expect(datos.positions[i + 1]).toBeLessThanOrEqual(maxY + 0.01);
    }

    const colores = new Set<string>();
    for (let i = 0; i < datos.colors.length; i += 3) {
      colores.add(
        `${datos.colors[i].toFixed(3)},${datos.colors[i + 1].toFixed(3)},${datos.colors[i + 2].toFixed(3)}`,
      );
    }
    expect(colores.size).toBeGreaterThan(4);
    expect(datos.alturaMax).toBeGreaterThan(datos.alturaMin);
  });

  it("las alturas simuladas crecen por época y respetan los estilos", () => {
    const features = Array.from({ length: 12 }, (_, i) =>
      cuadrado(0.001, 0.001, "012", i * 0.0013, (i % 3) * 0.0013, i + 1),
    );
    const resultados = (["1575", "1930", "1970", "1993"] as const).map((anio) =>
      construirEdificiosSimulados(features, opciones(anio), `semilla-${anio}`),
    );
    expect(resultados.map((r) => r.epoca)).toEqual([
      "colonial",
      "tradicional",
      "moderno",
      "contemporaneo",
    ]);
    expect(resultados[1].alturaMax).toBeGreaterThan(resultados[0].alturaMax);
    expect(resultados[2].alturaMax).toBeGreaterThan(resultados[1].alturaMax);
    expect(resultados[3].alturaMax).toBeGreaterThan(resultados[2].alturaMax);

    for (const resultado of resultados) {
      const estilo = ESTILOS_EPOCA[resultado.epoca as EpocaEdificios];
      expect(resultado.alturaMax).toBeGreaterThanOrEqual(estilo.minPisos * ALTURA_PISO_M);
      expect(resultado.alturaMax).toBeLessThanOrEqual(estilo.maxPisos * ALTURA_PISO_M + 2.4 + 1e-6);
    }
  });

  it("escala con la exageración y en 0 solo deja cubiertas planas", () => {
    const features = [cuadrado(0.001, 0.001, "012", 0, 0, 1)];
    const normal = construirEdificiosSimulados(features, opciones(1993, 0.1), "escala");
    const grande = construirEdificiosSimulados(features, opciones(1993, 0.5), "escala");
    const plano = construirEdificiosSimulados(features, opciones(1993, 0), "escala");
    expect(grande.alturaMax).toBeCloseTo(normal.alturaMax * 5, 4);
    expect(normal.alturaPiso).toBeCloseTo(ALTURA_PISO_M, 5);
    expect(grande.alturaPiso).toBeCloseTo(ALTURA_PISO_M * 5, 5);
    expect(plano.alturaPiso).toBe(0);
    for (let i = 0; i < grande.fachadas.length; i += 3) {
      if (grande.fachadas[i + 2] > 0) {
        const pisos = grande.fachadas[i + 2] / grande.alturaPiso;
        expect(pisos).toBeCloseTo(Math.round(pisos), 5);
      }
    }
    expect(plano.cantidadEdificios).toBe(normal.cantidadEdificios);
    expect(plano.alturaMin).toBe(0);
    expect(plano.alturaMax).toBe(0);
    expect(plano.positions.length).toBeGreaterThan(0);
    expect(plano.positions.length).toBeLessThan(normal.positions.length);
    for (let i = 0; i < plano.positions.length; i += 3) {
      expect(plano.positions[i + 2]).toBe(0);
      expect(plano.normals[i + 2]).toBeCloseTo(1, 6);
    }
  });

  it("apoya los edificios en la elevación del terreno y usa cimentación", () => {
    const features = [cuadrado(0.001, 0.001, "012", 0, 0, 4)];
    let centros = 0;
    const datos = construirEdificiosSimulados(
      features,
      opciones(1993, 0.5, (lon, lat) => {
        centros++;
        expect(lon).toBeGreaterThanOrEqual(origen[0]);
        expect(lon).toBeLessThanOrEqual(origen[0] + 0.001);
        expect(lat).toBeGreaterThanOrEqual(origen[1]);
        expect(lat).toBeLessThanOrEqual(origen[1] + 0.001);
        return 25;
      }),
      "base",
    );
    expect(centros).toBeGreaterThanOrEqual(datos.cantidadEdificios);
    let zMin = Infinity;
    let zMax = -Infinity;
    for (let i = 2; i < datos.positions.length; i += 3) {
      zMin = Math.min(zMin, datos.positions[i]);
      zMax = Math.max(zMax, datos.positions[i]);
    }
    expect(zMin).toBeCloseTo(25 - PROFUNDIDAD_CIMENTACION_M, 4);
    expect(zMax).toBeCloseTo(25 + MARGEN_APOYO_M + datos.alturaMax, 4);

    const plano = construirEdificiosSimulados(features, opciones(1993, 0, () => 25), "base");
    for (let i = 2; i < plano.positions.length; i += 3) {
      expect(plano.positions[i]).toBeCloseTo(25 + MARGEN_APOYO_M, 4);
    }
  });

  it("apoya cada edificio en la cota más alta de su huella y cimenta hasta la más baja", () => {
    const muestras: number[] = [];
    const terreno = (lon: number, lat: number) => {
      const z = (lon - origen[0]) * 4000 + (lat - origen[1]) * 3000;
      muestras.push(z);
      return z;
    };
    const datos = construirEdificiosSimulados(
      [cuadrado(0.0002, 0.0002, "012", 0, 0, 5)],
      opciones(1993, 0.5, terreno),
      "pendiente",
    );
    expect(datos.cantidadEdificios).toBe(1);
    const minTerreno = Math.min(...muestras);
    const maxTerreno = Math.max(...muestras);
    let zMin = Infinity;
    let zMax = -Infinity;
    for (let i = 2; i < datos.positions.length; i += 3) {
      zMin = Math.min(zMin, datos.positions[i]);
      zMax = Math.max(zMax, datos.positions[i]);
    }
    expect(zMin).toBeCloseTo(minTerreno - PROFUNDIDAD_CIMENTACION_M, 4);
    expect(zMax).toBeCloseTo(maxTerreno + MARGEN_APOYO_M + datos.alturaMax, 4);
    expect(zMax).toBeGreaterThan(maxTerreno + datos.alturaMax);
  });

  it("soporta MultiPolygon, manzanas cóncavas y degeneradas", () => {
    const [lon, lat] = origen;
    const multi: Feature = {
      type: "Feature",
      properties: { layer: "012", num_id: 9 },
      geometry: {
        type: "MultiPolygon",
        coordinates: [
          [[[lon, lat], [lon + 0.0008, lat], [lon + 0.0008, lat + 0.0008], [lon, lat + 0.0008], [lon, lat]]],
          [[[lon + 0.002, lat], [lon + 0.0028, lat], [lon + 0.0028, lat + 0.0008], [lon + 0.002, lat + 0.0008], [lon + 0.002, lat]]],
        ],
      },
    };
    const concava: Feature = {
      type: "Feature",
      properties: { layer: "012", num_id: 10 },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [lon, lat],
            [lon + 0.001, lat],
            [lon + 0.001, lat + 0.0003],
            [lon + 0.0004, lat + 0.0003],
            [lon + 0.0004, lat + 0.001],
            [lon, lat + 0.001],
            [lon, lat],
          ],
        ],
      },
    };
    const degenerada: Feature = {
      type: "Feature",
      properties: { layer: "012", num_id: 11 },
      geometry: {
        type: "Polygon",
        coordinates: [[[lon, lat], [lon + 0.001, lat], [lon + 0.001, lat], [lon, lat]]],
      },
    };
    const datos = construirEdificiosSimulados(
      [multi, concava, degenerada],
      opciones(1993),
      "formas",
    );
    expect(datos.cantidadManzanas).toBe(3);
    expect(datos.cantidadEdificios).toBeGreaterThanOrEqual(3);
    expect(Array.from(datos.positions).every(Number.isFinite)).toBe(true);

    const anular: Feature = {
      type: "Feature",
      properties: { layer: "012", num_id: 12 },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [lon, lat],
            [lon + 0.001, lat],
            [lon + 0.001, lat + 0.001],
            [lon, lat + 0.001],
            [lon, lat],
          ],
          [
            [lon + 0.00005, lat + 0.00005],
            [lon + 0.00095, lat + 0.00005],
            [lon + 0.00095, lat + 0.00095],
            [lon + 0.00005, lat + 0.00095],
            [lon + 0.00005, lat + 0.00005],
          ],
        ],
      },
    };
    const conHueco = construirEdificiosSimulados([anular], opciones(1993), "hueco");
    expect(conHueco.cantidadEdificios).toBe(0);
    expect(conHueco.positions.length).toBe(0);

    const vacio: FeatureCollection = { type: "FeatureCollection", features: [] };
    const sinDatos = construirEdificiosSimulados(vacio.features, opciones(1993), "vacio");
    expect(sinDatos.cantidadManzanas).toBe(0);
    expect(sinDatos.origenMercator[0]).toBeCloseTo(0.2158, 3);
    expect(sinDatos.escalaMercator).toBeGreaterThan(0);
  });

  it("expone metadatos ilustrativos por edificio coherentes con sus cajas", () => {
    const features = [
      cuadrado(0.001, 0.001, "012", 0, 0, 1),
      cuadrado(0.001, 0.001, "012", 0.002, 0, 2),
    ];
    const datos = construirEdificiosSimulados(features, opciones(1993, 0.5), "ficha");
    expect(datos.edificios).toHaveLength(datos.cantidadEdificios);
    expect(datos.cajas.length).toBe(datos.cantidadEdificios * 6);
    const estilo = ESTILOS_EPOCA.contemporaneo;
    datos.edificios.forEach((info, i) => {
      expect(info.indice).toBe(i);
      expect(info.epoca).toBe("contemporaneo");
      expect(info.pisos).toBeGreaterThanOrEqual(estilo.minPisos);
      expect(info.pisos).toBeLessThanOrEqual(estilo.maxPisos);
      expect(info.alturaParedes).toBeCloseTo(info.pisos * datos.alturaPiso, 5);
      expect(info.alturaVisual).toBeGreaterThanOrEqual(info.alturaParedes);
      if (info.techoDosAguas) {
        expect(info.alturaVisual).toBeGreaterThan(info.alturaParedes);
      }
      expect(info.areaHuellaM2).toBeGreaterThan(0);
      expect(Number.isFinite(info.semilla)).toBe(true);
      expect(datos.cajas[i * 6 + 5] - datos.cajas[i * 6 + 2]).toBeCloseTo(info.alturaVisual, 4);
    });

    const plano = construirEdificiosSimulados(features, opciones(1993, 0), "ficha");
    expect(plano.edificios).toHaveLength(plano.cantidadEdificios);
    for (const info of plano.edificios) {
      expect(info.pisos).toBeGreaterThanOrEqual(estilo.minPisos);
      expect(info.alturaParedes).toBe(0);
      expect(info.alturaVisual).toBe(0);
      expect(info.techoDosAguas).toBe(false);
      expect(info.areaHuellaM2).toBeGreaterThan(0);
    }
  });

  it("limita la cantidad de edificios por manzana", () => {
    const features = Array.from({ length: 40 }, (_, i) =>
      cuadrado(0.002, 0.002, "012", (i % 8) * 0.0025, Math.floor(i / 8) * 0.0025, i + 1),
    );
    const datos = construirEdificiosSimulados(features, opciones(1993), "limite");
    expect(datos.cantidadManzanas).toBe(40);
    expect(datos.cantidadEdificios).toBeGreaterThan(40);
    expect(datos.cantidadEdificios).toBeLessThanOrEqual(40 * ESTILOS_EPOCA.contemporaneo.maxLotes);
    expect(datos.cantidadTriangulos).toBe(datos.positions.length / 9);
    expect(datos.normals.length).toBe(datos.positions.length);
    expect(datos.colors.length).toBe(datos.positions.length);
    expect(datos.fachadas.length).toBe(datos.positions.length);
  });
});
