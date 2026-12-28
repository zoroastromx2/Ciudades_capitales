import { Color, ShapeUtils, Vector2 } from "three";
import { colorLineaCapa, paletaCapa } from "./capas";
import { anilloAbierto, poligonosDeFeature } from "./edificios";
import {
  aMetrosLocales,
  lonLatAMercator,
  metrosAMercator,
  type LonLat,
} from "./mercator";
import type { CapaMeta, Feature, Posicion } from "./tipos";

export const DESPLAZAMIENTO_LLENADO_M = 2;
export const DESPLAZAMIENTO_LINEA_M = 3;
export const LADO_MAX_LLENADO_M = 100;

interface PuntoRelleno {
  lon: number;
  lat: number;
  x: number;
  y: number;
}

function subdividirTriangulo(
  a: PuntoRelleno,
  b: PuntoRelleno,
  c: PuntoRelleno,
  salida: [PuntoRelleno, PuntoRelleno, PuntoRelleno][],
  profundidad = 0,
): void {
  const ab = Math.hypot(a.x - b.x, a.y - b.y);
  const bc = Math.hypot(b.x - c.x, b.y - c.y);
  const ca = Math.hypot(c.x - a.x, c.y - a.y);
  if (Math.max(ab, bc, ca) <= LADO_MAX_LLENADO_M || profundidad >= 8) {
    salida.push([a, b, c]);
    return;
  }
  const medio = (p: PuntoRelleno, q: PuntoRelleno): PuntoRelleno => ({
    lon: (p.lon + q.lon) / 2,
    lat: (p.lat + q.lat) / 2,
    x: (p.x + q.x) / 2,
    y: (p.y + q.y) / 2,
  });
  if (ab >= bc && ab >= ca) {
    const m = medio(a, b);
    subdividirTriangulo(a, m, c, salida, profundidad + 1);
    subdividirTriangulo(m, b, c, salida, profundidad + 1);
  } else if (bc >= ca) {
    const m = medio(b, c);
    subdividirTriangulo(a, b, m, salida, profundidad + 1);
    subdividirTriangulo(a, m, c, salida, profundidad + 1);
  } else {
    const m = medio(c, a);
    subdividirTriangulo(a, b, m, salida, profundidad + 1);
    subdividirTriangulo(m, b, c, salida, profundidad + 1);
  }
}

export interface GeometriaCapas {
  positions: Float32Array;
  colors: Float32Array;
}

export interface DatosCapasVectoriales {
  rellenos: GeometriaCapas | null;
  lineas: GeometriaCapas | null;
  origenMercator: [number, number];
  escalaMercator: number;
}

export interface OpcionesCapasVectoriales {
  origen: LonLat;
  capasVisibles: ReadonlySet<string>;
  capasPorLayer: ReadonlyMap<string, CapaMeta>;
  elevacion: (lon: number, lat: number) => number;
}

function lineasDeFeature(feature: Feature): Posicion[][] {
  if (feature.geometry.type === "LineString") {
    return [feature.geometry.coordinates as Posicion[]];
  }
  if (feature.geometry.type === "MultiLineString") {
    return feature.geometry.coordinates as Posicion[][];
  }
  return [];
}

export function construirCapasVectoriales(
  features: Feature[],
  opciones: OpcionesCapasVectoriales,
): DatosCapasVectoriales {
  const { origen, capasVisibles, capasPorLayer, elevacion } = opciones;
  const posRelleno: number[] = [];
  const colRelleno: number[] = [];
  const posLinea: number[] = [];
  const colLinea: number[] = [];

  const colorRelleno = new Map<string, Color>();
  const colorBorde = new Map<string, Color>();
  const colorLinea = new Map<string, Color>();

  const agregarLinea = (
    lon1: number,
    lat1: number,
    lon2: number,
    lat2: number,
    color: Color,
    profundidad = 0,
  ) => {
    const [x1, y1] = aMetrosLocales(lon1, lat1, origen);
    const [x2, y2] = aMetrosLocales(lon2, lat2, origen);
    if (Math.hypot(x2 - x1, y2 - y1) > LADO_MAX_LLENADO_M && profundidad < 8) {
      const lonMedio = (lon1 + lon2) / 2;
      const latMedio = (lat1 + lat2) / 2;
      agregarLinea(lon1, lat1, lonMedio, latMedio, color, profundidad + 1);
      agregarLinea(lonMedio, latMedio, lon2, lat2, color, profundidad + 1);
      return;
    }
    const z1 = elevacion(lon1, lat1) + DESPLAZAMIENTO_LINEA_M;
    const z2 = elevacion(lon2, lat2) + DESPLAZAMIENTO_LINEA_M;
    posLinea.push(x1, y1, z1, x2, y2, z2);
    colLinea.push(color.r, color.g, color.b, color.r, color.g, color.b);
  };

  for (const feature of features) {
    const props = feature.properties;
    const layer = props.layer;
    if (!capasVisibles.has(layer)) continue;
    const capa = capasPorLayer.get(layer);
    if (!capa) continue;
    const p = paletaCapa(capa.color);

    const poligonos = poligonosDeFeature(feature);
    if (poligonos.length) {
      // Las manzanas (012) se extruyen en 3D en otro BufferGeometry.
      if (layer === "012") continue;
      const cRelleno = colorRelleno.get(layer) ?? new Color(p.relleno);
      colorRelleno.set(layer, cRelleno);
      const cBorde = colorBorde.get(layer) ?? new Color(p.borde);
      colorBorde.set(layer, cBorde);
      for (const poligono of poligonos) {
        const anillos = poligono.map(anilloAbierto).filter((a) => a.length >= 3);
        if (!anillos.length) continue;
        const contorno = anillos[0];
        const huecos = anillos.slice(1);
        const todos: [number, number][] = [...contorno, ...huecos.flat()];
        const locales = todos.map(([lon, lat]) => aMetrosLocales(lon, lat, origen));
        const vecContorno = contorno.map(
          (_, i) => new Vector2(locales[i][0], locales[i][1]),
        );
        let offset = contorno.length;
        const vecHuecos = huecos.map((h) => {
          const arr = h.map(
            (_, j) => new Vector2(locales[offset + j][0], locales[offset + j][1]),
          );
          offset += h.length;
          return arr;
        });
        const caras = ShapeUtils.triangulateShape(vecContorno, vecHuecos);
        const puntos: PuntoRelleno[] = todos.map(([lon, lat], idx) => ({
          lon,
          lat,
          x: locales[idx][0],
          y: locales[idx][1],
        }));
        const triangulos: [PuntoRelleno, PuntoRelleno, PuntoRelleno][] = [];
        for (const [ia, ib, ic] of caras) {
          subdividirTriangulo(puntos[ia], puntos[ib], puntos[ic], triangulos);
        }
        for (const triangulo of triangulos) {
          for (const punto of triangulo) {
            posRelleno.push(
              punto.x,
              punto.y,
              elevacion(punto.lon, punto.lat) + DESPLAZAMIENTO_LLENADO_M,
            );
            colRelleno.push(cRelleno.r, cRelleno.g, cRelleno.b);
          }
        }
        for (const anillo of anillos) {
          for (let i = 0; i < anillo.length; i++) {
            const [lon1, lat1] = anillo[i];
            const [lon2, lat2] = anillo[(i + 1) % anillo.length];
            agregarLinea(lon1, lat1, lon2, lat2, cBorde);
          }
        }
      }
      continue;
    }

    const lineas = lineasDeFeature(feature);
    if (lineas.length) {
      const cLinea =
        colorLinea.get(layer) ??
        new Color(colorLineaCapa(layer, capa.color));
      colorLinea.set(layer, cLinea);
      for (const linea of lineas) {
        if (linea.length < 2) continue;
        for (let i = 0; i < linea.length - 1; i++) {
          const [lon1, lat1] = linea[i];
          const [lon2, lat2] = linea[i + 1];
          agregarLinea(lon1, lat1, lon2, lat2, cLinea);
        }
      }
    }
  }

  const [ox, oy] = lonLatAMercator(origen[0], origen[1]);
  return {
    rellenos: posRelleno.length
      ? {
          positions: new Float32Array(posRelleno),
          colors: new Float32Array(colRelleno),
        }
      : null,
    lineas: posLinea.length
      ? {
          positions: new Float32Array(posLinea),
          colors: new Float32Array(colLinea),
        }
      : null,
    origenMercator: [ox, oy],
    escalaMercator: metrosAMercator(origen[1]),
  };
}

export interface OpcionesHuellaFantasma {
  origen: LonLat;
  elevacion: (lon: number, lat: number) => number;
  colorRelleno?: string;
  colorBorde?: string;
}

export function construirHuellaFantasma(
  features: Feature[],
  opciones: OpcionesHuellaFantasma,
): DatosCapasVectoriales {
  const {
    origen,
    elevacion,
    colorRelleno = "#b5532f",
    colorBorde = "#8f2f1f",
  } = opciones;
  const posRelleno: number[] = [];
  const colRelleno: number[] = [];
  const posLinea: number[] = [];
  const colLinea: number[] = [];
  const cRelleno = new Color(colorRelleno);
  const cBorde = new Color(colorBorde);

  const agregarLinea = (
    lon1: number,
    lat1: number,
    lon2: number,
    lat2: number,
    profundidad = 0,
  ) => {
    const [x1, y1] = aMetrosLocales(lon1, lat1, origen);
    const [x2, y2] = aMetrosLocales(lon2, lat2, origen);
    if (Math.hypot(x2 - x1, y2 - y1) > LADO_MAX_LLENADO_M && profundidad < 8) {
      const lonMedio = (lon1 + lon2) / 2;
      const latMedio = (lat1 + lat2) / 2;
      agregarLinea(lon1, lat1, lonMedio, latMedio, profundidad + 1);
      agregarLinea(lonMedio, latMedio, lon2, lat2, profundidad + 1);
      return;
    }
    const z1 = elevacion(lon1, lat1) + DESPLAZAMIENTO_LINEA_M + 1.2;
    const z2 = elevacion(lon2, lat2) + DESPLAZAMIENTO_LINEA_M + 1.2;
    posLinea.push(x1, y1, z1, x2, y2, z2);
    colLinea.push(cBorde.r, cBorde.g, cBorde.b, cBorde.r, cBorde.g, cBorde.b);
  };

  for (const feature of features) {
    if (feature.properties.layer !== "012") continue;
    const poligonos = poligonosDeFeature(feature);
    for (const poligono of poligonos) {
      const anillos = poligono.map(anilloAbierto).filter((a) => a.length >= 3);
      if (!anillos.length) continue;
      const contorno = anillos[0];
      const huecos = anillos.slice(1);
      const todos: [number, number][] = [...contorno, ...huecos.flat()];
      const locales = todos.map(([lon, lat]) => aMetrosLocales(lon, lat, origen));
      const vecContorno = contorno.map(
        (_, i) => new Vector2(locales[i][0], locales[i][1]),
      );
      let offset = contorno.length;
      const vecHuecos = huecos.map((h) => {
        const arr = h.map(
          (_, j) => new Vector2(locales[offset + j][0], locales[offset + j][1]),
        );
        offset += h.length;
        return arr;
      });
      const caras = ShapeUtils.triangulateShape(vecContorno, vecHuecos);
      const puntos: PuntoRelleno[] = todos.map(([lon, lat], idx) => ({
        lon,
        lat,
        x: locales[idx][0],
        y: locales[idx][1],
      }));
      const triangulos: [PuntoRelleno, PuntoRelleno, PuntoRelleno][] = [];
      for (const [ia, ib, ic] of caras) {
        subdividirTriangulo(puntos[ia], puntos[ib], puntos[ic], triangulos);
      }
      for (const triangulo of triangulos) {
        for (const punto of triangulo) {
          posRelleno.push(
            punto.x,
            punto.y,
            elevacion(punto.lon, punto.lat) + DESPLAZAMIENTO_LLENADO_M + 0.8,
          );
          colRelleno.push(cRelleno.r, cRelleno.g, cRelleno.b);
        }
      }
      for (const anillo of anillos) {
        for (let i = 0; i < anillo.length; i++) {
          const [lon1, lat1] = anillo[i];
          const [lon2, lat2] = anillo[(i + 1) % anillo.length];
          agregarLinea(lon1, lat1, lon2, lat2);
        }
      }
    }
  }

  const [ox, oy] = lonLatAMercator(origen[0], origen[1]);
  return {
    rellenos: posRelleno.length
      ? {
          positions: new Float32Array(posRelleno),
          colors: new Float32Array(colRelleno),
        }
      : null,
    lineas: posLinea.length
      ? {
          positions: new Float32Array(posLinea),
          colors: new Float32Array(colLinea),
        }
      : null,
    origenMercator: [ox, oy],
    escalaMercator: metrosAMercator(origen[1]),
  };
}
