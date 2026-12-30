export interface CapaMeta {
  layer: string;
  nombre: string;
  color: string;
  activo?: boolean;
  tipo?: string;
}

export interface StatsCapa {
  n: number;
  n_pol: number;
  n_line: number;
  n_point: number;
  area_ha: number;
}

export interface CorteMeta {
  corte: string;
  anio: string;
  titulo: string;
  capas: CapaMeta[];
  stats: Record<string, StatsCapa>;
}

export interface CiudadResumen {
  id: string;
  nombre: string;
  slug?: string;
  aliases?: string[];
}

export interface Meta {
  ciudad: string;
  localidad: string;
  slug?: string;
  aliases?: string[];
  crs_origen: string;
  bounds: [[number, number], [number, number]];
  cortes: CorteMeta[];
  capas: { layer: string; nombre: string; color: string }[];
  mapaBaseUrl?: string;
}

export type Posicion = [number, number];

export interface PoligonoGeoJSON {
  type: "Polygon";
  coordinates: Posicion[][];
}

export interface MultiPoligonoGeoJSON {
  type: "MultiPolygon";
  coordinates: Posicion[][][];
}

export interface FeatureProperties {
  layer: string;
  tabla?: string;
  num_id?: number;
  etiqueta?: string;
  angulo?: number;
  altura?: number;
}

export interface Feature {
  type: "Feature";
  properties: FeatureProperties;
  geometry: {
    type: string;
    coordinates: unknown;
  };
}

export interface FeaturePoligono extends Feature {
  geometry: PoligonoGeoJSON | MultiPoligonoGeoJSON;
}

export interface FeatureCollection {
  type: "FeatureCollection";
  features: Feature[];
}

export interface VarianteRelieve {
  factor: number;
  url: string | null;
}

export interface HillshadeMeta {
  fuente: string;
  bounds: [[number, number], [number, number]];
  variantes: VarianteRelieve[];
}

export interface TerrenoDem {
  fuente: string;
  bounds: [[number, number], [number, number]];
  ancho: number;
  alto: number;
  elevacionBase: number;
  elevacionMin: number;
  elevacionMax: number;
  elevaciones: number[];
}
