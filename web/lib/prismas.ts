import { Color, ShapeUtils, Vector2 } from "three";
import {
  ALTURA_MAX_M,
  ALTURA_MIN_M,
  aMetrosLocales,
  alturaVisualManzana,
  limitarExageracion,
  lonLatAMercator,
  metrosAMercator,
  type LonLat,
} from "./mercator";
import type { Feature, FeaturePoligono, Posicion } from "./tipos";

export interface OpcionesPrismas {
  origen: LonLat;
  exageracion: number;
  colorTapa?: string;
  colorPared?: string;
}

export interface DatosPrisma {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  cantidadManzanas: number;
  alturaMin: number;
  alturaMax: number;
  origenMercator: [number, number];
  escalaMercator: number;
}

export function esFeaturePoligono(feature: Feature): feature is FeaturePoligono {
  return feature.geometry.type === "Polygon" || feature.geometry.type === "MultiPolygon";
}

function poligonosDeFeature(feature: FeaturePoligono): Posicion[][][] {
  if (feature.geometry.type === "Polygon") {
    return [feature.geometry.coordinates as Posicion[][]];
  }
  return feature.geometry.coordinates as Posicion[][][];
}

function anilloAbierto(anillo: Posicion[]): LonLat[] {
  const puntos: LonLat[] = anillo.map((p) => [p[0], p[1]]);
  if (puntos.length > 1) {
    const primero = puntos[0];
    const ultimo = puntos[puntos.length - 1];
    if (primero[0] === ultimo[0] && primero[1] === ultimo[1]) puntos.pop();
  }
  return puntos;
}

export function construirPrismasManzanas(
  features: Feature[],
  opciones: OpcionesPrismas,
): DatosPrisma {
  const origen = opciones.origen;
  const exageracion = limitarExageracion(opciones.exageracion);
  const colorTapa = new Color(opciones.colorTapa ?? "#e09a73");
  const colorPared = new Color(opciones.colorPared ?? "#b55c37");

  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  let cantidadManzanas = 0;
  let alturaMin = Infinity;
  let alturaMax = 0;

  for (const feature of features) {
    if (feature.properties.layer !== "012" || !esFeaturePoligono(feature)) continue;
    for (const poligono of poligonosDeFeature(feature)) {
      const contorno = anilloAbierto(poligono[0] ?? []);
      if (contorno.length < 3) continue;
      const locales = contorno.map(([lon, lat]) => aMetrosLocales(lon, lat, origen));
      let dobleArea = 0;
      for (let i = 0; i < locales.length; i++) {
        const [x1, y1] = locales[i];
        const [x2, y2] = locales[(i + 1) % locales.length];
        dobleArea += x1 * y2 - x2 * y1;
      }
      const area = Math.abs(dobleArea) / 2;
      if (area <= 0) continue;
      const altura = alturaVisualManzana(area, exageracion);
      const proporcion = (altura / exageracion - ALTURA_MIN_M) / (ALTURA_MAX_M - ALTURA_MIN_M);
      const factor = 0.8 + 0.2 * Math.min(1, Math.max(0, proporcion));

      const tapa = colorTapa.clone().multiplyScalar(factor);
      const pared = colorPared.clone().multiplyScalar(factor);

      const vectores = locales.map(([x, y]) => new Vector2(x, y));
      const caras = ShapeUtils.triangulateShape(vectores, []);
      for (const [ia, ib, ic] of caras) {
        for (const idx of [ia, ib, ic]) {
          const [x, y] = locales[idx];
          positions.push(x, y, altura);
          normals.push(0, 0, 1);
          colors.push(tapa.r, tapa.g, tapa.b);
        }
      }

      const signo = dobleArea >= 0 ? 1 : -1;
      for (let i = 0; i < locales.length; i++) {
        const [x1, y1] = locales[i];
        const [x2, y2] = locales[(i + 1) % locales.length];
        const dx = x2 - x1;
        const dy = y2 - y1;
        const longitud = Math.hypot(dx, dy);
        if (longitud === 0) continue;
        const nx = (signo * dy) / longitud;
        const ny = (-signo * dx) / longitud;

        const agregarVertice = (x: number, y: number, z: number) => {
          positions.push(x, y, z);
          normals.push(nx, ny, 0);
          colors.push(pared.r, pared.g, pared.b);
        };
        agregarVertice(x1, y1, 0);
        agregarVertice(x2, y2, 0);
        agregarVertice(x2, y2, altura);
        agregarVertice(x1, y1, 0);
        agregarVertice(x2, y2, altura);
        agregarVertice(x1, y1, altura);
      }

      cantidadManzanas++;
      if (altura < alturaMin) alturaMin = altura;
      if (altura > alturaMax) alturaMax = altura;
    }
  }

  const [ox, oy] = lonLatAMercator(origen[0], origen[1]);
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    colors: new Float32Array(colors),
    cantidadManzanas,
    alturaMin: cantidadManzanas ? alturaMin : 0,
    alturaMax,
    origenMercator: [ox, oy],
    escalaMercator: metrosAMercator(origen[1]),
  };
}
