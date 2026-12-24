export interface PaletaCapa {
  relleno: string;
  borde: string;
  linea: string;
  etiqueta: string;
  muestra: string;
}

export const COLOR_MANZANA = "#737373";

export const PALETA_CAPAS: Record<string, PaletaCapa> = {
  "7": { relleno: "#c76b43", borde: "#8c462a", linea: "#6f5e50", etiqueta: "#3e3128", muestra: "#c76b43" },
  "5": { relleno: "#63a4c9", borde: "#2f76a0", linea: "#2f76a0", etiqueta: "#1d5e83", muestra: "#3f8fbd" },
  "3": { relleno: "#4a8674", borde: "#2c5a4b", linea: "#2c5a4b", etiqueta: "#2c5a4b", muestra: "#4a8674" },
  "6": { relleno: "#a07ab8", borde: "#6f4b86", linea: "#6f4b86", etiqueta: "#7b4a96", muestra: "#8f63aa" },
  "35": { relleno: "#4b4b4b", borde: "#333333", linea: "#333333", etiqueta: "#333333", muestra: "#3a3a3a" },
  default: { relleno: "#9a9a94", borde: "#666660", linea: "#666660", etiqueta: "#454540", muestra: "#8a8a84" },
};

export function paletaCapa(color?: string): PaletaCapa {
  return PALETA_CAPAS[String(color)] ?? PALETA_CAPAS.default;
}

export function colorLineaCapa(layer: string, color?: string): string {
  return layer === "012" ? "#4f4f4f" : paletaCapa(color).linea;
}

export function colorMuestraCapa(layer: string, color?: string): string {
  return layer === "012" ? COLOR_MANZANA : paletaCapa(color).muestra;
}
