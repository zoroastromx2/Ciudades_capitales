import { Color } from "three";
import { describe, expect, it } from "vitest";
import {
  DESPLAZAMIENTO_LLENADO_M,
  DESPLAZAMIENTO_LINEA_M,
  construirCapasVectoriales,
  construirHuellaFantasma,
} from "./capasVectoriales";
import type { CapaMeta, Feature } from "./tipos";

const origen: [number, number] = [-102.3, 21.88];

function capa(layer: string, color: string): CapaMeta {
  return { layer, nombre: layer, color };
}

function poligono(layer: string, d = 0.001): Feature {
  const [lon, lat] = origen;
  return {
    type: "Feature",
    properties: { layer },
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [lon, lat],
          [lon + d, lat],
          [lon + d, lat + d],
          [lon, lat + d],
          [lon, lat],
        ],
      ],
    },
  };
}

function linea(layer: string): Feature {
  const [lon, lat] = origen;
  return {
    type: "Feature",
    properties: { layer },
    geometry: {
      type: "LineString",
      coordinates: [
        [lon, lat],
        [lon + 0.001, lat],
        [lon + 0.002, lat + 0.001],
      ],
    },
  };
}

const capas = new Map<string, CapaMeta>([
  ["012", capa("012", "7")],
  ["100", capa("100", "5")],
  ["210", capa("210", "35")],
]);

describe("construirCapasVectoriales", () => {
  it("drapea polígonos y líneas con la elevación y el desplazamiento", () => {
    const datos = construirCapasVectoriales([poligono("100")], {
      origen,
      capasVisibles: new Set(["100"]),
      capasPorLayer: capas,
      elevacion: () => 10,
    });
    expect(datos.rellenos).not.toBeNull();
    expect(datos.lineas).not.toBeNull();
    const zRelleno = datos.rellenos!.positions[2];
    expect(zRelleno).toBe(10 + DESPLAZAMIENTO_LLENADO_M);
    const zLinea = datos.lineas!.positions[2];
    expect(zLinea).toBe(10 + DESPLAZAMIENTO_LINEA_M);
    // Un polígono cuadrado subdividido para seguir el relieve, y bordes subdivididos
    expect(datos.rellenos!.positions.length).toBeGreaterThan(6 * 3);
    expect(datos.rellenos!.positions.length % 9).toBe(0);
    expect(datos.lineas!.positions.length).toBeGreaterThan(4 * 2 * 3);
    expect(datos.lineas!.positions.length % 6).toBe(0);
    const color = new Color("#63a4c9");
    expect(datos.rellenos!.colors[0]).toBeCloseTo(color.r, 6);
    expect(datos.rellenos!.colors[1]).toBeCloseTo(color.g, 6);
    expect(datos.rellenos!.colors[2]).toBeCloseTo(color.b, 6);
  });

  it("marca agua y flujo en líneas de capas color 5 y los omite en otras capas", () => {
    const agua = construirCapasVectoriales([linea("100")], {
      origen,
      capasVisibles: new Set(["100"]),
      capasPorLayer: capas,
      elevacion: () => 0,
    });
    expect(agua.tieneAgua).toBe(true);
    expect(agua.lineas).not.toBeNull();
    const vertices = agua.lineas!.positions.length / 3;
    expect(agua.lineas!.agua!.length).toBe(vertices);
    expect(agua.lineas!.flujo!.length).toBe(vertices);
    expect(Array.from(agua.lineas!.agua!).every((v) => v === 1)).toBe(true);
    const flujo = agua.lineas!.flujo!;
    expect(flujo[0]).toBe(0);
    for (let i = 0; i < flujo.length; i += 2) {
      expect(flujo[i + 1]).toBeGreaterThan(flujo[i]);
      if (i > 0) expect(flujo[i]).toBeCloseTo(flujo[i - 1], 6);
    }

    const otra = construirCapasVectoriales([linea("210")], {
      origen,
      capasVisibles: new Set(["210"]),
      capasPorLayer: capas,
      elevacion: () => 0,
    });
    expect(otra.tieneAgua).toBe(false);
    expect(Array.from(otra.lineas!.agua!).every((v) => v === 0)).toBe(true);
    expect(Array.from(otra.lineas!.flujo!).every((v) => v === 0)).toBe(true);
  });

  it("marca solo el relleno de polígonos de agua y no su borde", () => {
    const agua = construirCapasVectoriales([poligono("100")], {
      origen,
      capasVisibles: new Set(["100"]),
      capasPorLayer: capas,
      elevacion: () => 0,
    });
    expect(agua.tieneAgua).toBe(true);
    expect(agua.rellenos!.agua!.length).toBe(agua.rellenos!.positions.length / 3);
    expect(Array.from(agua.rellenos!.agua!).every((v) => v === 1)).toBe(true);
    expect(Array.from(agua.lineas!.agua!).every((v) => v === 0)).toBe(true);
    expect(Array.from(agua.lineas!.flujo!).every((v) => v === 0)).toBe(true);
  });

  it("omite los polígonos de manzana (012) pero conserva sus líneas", () => {
    const datos = construirCapasVectoriales([poligono("012"), linea("012")], {
      origen,
      capasVisibles: new Set(["012"]),
      capasPorLayer: capas,
      elevacion: () => 0,
    });
    expect(datos.rellenos).toBeNull();
    expect(datos.lineas).not.toBeNull();
    // Las dos líneas superan 100 m, así que cada una se subdivide en dos.
    expect(datos.lineas!.positions.length).toBe(4 * 2 * 3);
    const gris = new Color("#4f4f4f");
    expect(datos.lineas!.colors[0]).toBeCloseTo(gris.r, 6);
  });

  it("ignora capas no visibles y respeta la elevación variable por vértice", () => {
    const datos = construirCapasVectoriales([poligono("100"), linea("210")], {
      origen,
      capasVisibles: new Set(["100"]),
      capasPorLayer: capas,
      elevacion: (lon) => (lon - origen[0]) * 1000,
    });
    expect(datos.rellenos).not.toBeNull();
    expect(datos.lineas).not.toBeNull();
    const zs = new Set<number>();
    for (let i = 2; i < datos.rellenos!.positions.length; i += 3) {
      zs.add(datos.rellenos!.positions[i]);
    }
    expect(zs.size).toBeGreaterThan(1);
    expect(Math.min(...zs)).toBeGreaterThanOrEqual(DESPLAZAMIENTO_LLENADO_M - 1e-3);
  });

  it("subdivide rellenos y bordes grandes y muestrea la elevación en los puntos nuevos", () => {
    const grande = poligono("100", 0.01);
    const elevacion = (lon: number, lat: number) =>
      ((lon - origen[0]) * 100000) ** 2 + ((lat - origen[1]) * 100000) ** 2;
    const datos = construirCapasVectoriales([grande], {
      origen,
      capasVisibles: new Set(["100"]),
      capasPorLayer: capas,
      elevacion,
    });
    expect(datos.rellenos).not.toBeNull();
    expect(datos.lineas).not.toBeNull();
    // Un cuadrado de 2 triángulos daría 18 números; subdividido tiene muchos más.
    expect(datos.rellenos!.positions.length).toBeGreaterThan(6 * 3);
    expect(datos.rellenos!.positions.length % 9).toBe(0);
    expect(datos.lineas!.positions.length).toBeGreaterThan(4 * 2 * 3);
    const alturas = new Set<number>();
    for (let i = 2; i < datos.rellenos!.positions.length; i += 3) {
      alturas.add(Number(datos.rellenos!.positions[i].toFixed(3)));
    }
    // Solo las alturas de las esquinas darían 4 valores; los puntos medios agregan más.
    expect(alturas.size).toBeGreaterThan(4);

    // Triángulo con la hipotenusa más larga (> 100 m) y elevación no lineal:
    // el punto medio debe muestrear la elevación en su lon/lat interpolada.
    const [lon0, lat0] = origen;
    const lon1 = lon0 + 0.001;
    const lat2 = lat0 + 0.001;
    const triangulo: Feature = {
      type: "Feature",
      properties: { layer: "100" },
      geometry: {
        type: "Polygon",
        coordinates: [[[lon0, lat0], [lon1, lat0], [lon0, lat2], [lon0, lat0]]],
      },
    };
    const conTriangulo = construirCapasVectoriales([triangulo], {
      origen,
      capasVisibles: new Set(["100"]),
      capasPorLayer: capas,
      elevacion,
    });
    const zEsperado = elevacion((lon0 + lon1) / 2, (lat0 + lat2) / 2) + DESPLAZAMIENTO_LLENADO_M;
    const zs = [];
    for (let i = 2; i < conTriangulo.rellenos!.positions.length; i += 3) {
      zs.push(conTriangulo.rellenos!.positions[i]);
    }
    expect(zs.some((z) => Math.abs(z - zEsperado) < 0.01)).toBe(true);
  });

  it("respeta el límite de 100 m al subdividir", () => {
    const abajo = construirCapasVectoriales([poligono("100", 0.0006)], {
      origen,
      capasVisibles: new Set(["100"]),
      capasPorLayer: capas,
      elevacion: () => 0,
    });
    const arriba = construirCapasVectoriales([poligono("100", 0.0007)], {
      origen,
      capasVisibles: new Set(["100"]),
      capasPorLayer: capas,
      elevacion: () => 0,
    });
    // Lado menor a 71 m (diagonal < 100 m): no divide; lado de 0.0007 supera 100 m en diagonal.
    expect(abajo.rellenos!.positions.length).toBe(6 * 3);
    expect(arriba.rellenos!.positions.length).toBeGreaterThan(6 * 3);
    expect(abajo.lineas!.positions.length).toBe(4 * 2 * 3);
    expect(arriba.lineas!.positions.length).toBe(4 * 2 * 3);
  });

  it("devuelve origen Mercator y escala aunque no haya geometrías", () => {
    const datos = construirCapasVectoriales([], {
      origen,
      capasVisibles: new Set(["100"]),
      capasPorLayer: capas,
      elevacion: () => 0,
    });
    expect(datos.rellenos).toBeNull();
    expect(datos.lineas).toBeNull();
    expect(datos.origenMercator[0]).toBeCloseTo(0.2158, 3);
    expect(datos.escalaMercator).toBeGreaterThan(0);
  });

  it("construye la huella fantasma solo con manzanas y el color pedido", () => {
    const datos = construirHuellaFantasma(
      [poligono("012"), poligono("100")],
      { origen, elevacion: () => 10, colorRelleno: "#ffffff", colorBorde: "#ffffff" },
    );
    expect(datos.rellenos).not.toBeNull();
    expect(datos.lineas).not.toBeNull();
    expect(datos.rellenos!.positions[2]).toBeCloseTo(
      10 + DESPLAZAMIENTO_LLENADO_M + 0.8,
      5,
    );
    expect(datos.lineas!.positions[2]).toBeCloseTo(
      10 + DESPLAZAMIENTO_LINEA_M + 1.2,
      5,
    );
    expect(Array.from(datos.rellenos!.colors).every((v) => v === 1)).toBe(true);
  });
});
