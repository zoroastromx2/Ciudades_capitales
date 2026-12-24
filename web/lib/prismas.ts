import { Color, ShapeUtils, Vector2 } from "three";
import {
  aMetrosLocales,
  alturaVisualManzana,
  limitarExageracion,
  lonLatAMercator,
  metrosAMercator,
  metrosLocalesALonLat,
  type LonLat,
} from "./mercator";
import type { Feature, FeaturePoligono, Posicion } from "./tipos";

export interface OpcionesPrismas {
  origen: LonLat;
  exageracion: number;
  elevacionBase?: (lon: number, lat: number) => number;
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
  const altura = alturaVisualManzana(exageracion);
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
      let sumaCx = 0;
      let sumaCy = 0;
      for (let i = 0; i < locales.length; i++) {
        const [x1, y1] = locales[i];
        const [x2, y2] = locales[(i + 1) % locales.length];
        const cruce = x1 * y2 - x2 * y1;
        dobleArea += cruce;
        sumaCx += (x1 + x2) * cruce;
        sumaCy += (y1 + y2) * cruce;
      }
      if (dobleArea === 0) continue;
      const [centroLon, centroLat] = metrosLocalesALonLat(
        sumaCx / (3 * dobleArea),
        sumaCy / (3 * dobleArea),
        origen,
      );
      const baseBruta = opciones.elevacionBase ? opciones.elevacionBase(centroLon, centroLat) : 0;
      const base = Number.isFinite(baseBruta) ? baseBruta : 0;
      const tapaZ = base + altura;

      const vectores = locales.map(([x, y]) => new Vector2(x, y));
      const caras = ShapeUtils.triangulateShape(vectores, []);
      for (const [ia, ib, ic] of caras) {
        for (const idx of [ia, ib, ic]) {
          const [x, y] = locales[idx];
          positions.push(x, y, tapaZ);
          normals.push(0, 0, 1);
          colors.push(colorTapa.r, colorTapa.g, colorTapa.b);
        }
      }

      if (altura > 0) {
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
            colors.push(colorPared.r, colorPared.g, colorPared.b);
          };
          agregarVertice(x1, y1, base);
          agregarVertice(x2, y2, base);
          agregarVertice(x2, y2, tapaZ);
          agregarVertice(x1, y1, base);
          agregarVertice(x2, y2, tapaZ);
          agregarVertice(x1, y1, tapaZ);
        }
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
