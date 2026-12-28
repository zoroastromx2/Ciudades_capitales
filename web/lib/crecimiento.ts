import type { CorteMeta } from "./tipos";

export interface PuntoCrecimiento {
  idx: number;
  corte: string;
  anio: string;
  titulo: string;
  manzanas: number;
  areaHa: number;
  deltaManzanas: number | null;
  deltaHa: number | null;
  pctArea: number | null;
  anioAnterior: string | null;
}

export function calcularSerieCrecimiento(cortes: readonly CorteMeta[]): PuntoCrecimiento[] {
  return cortes.map((corte, idx) => {
    const st = corte.stats["012"];
    const manzanas = st?.n_pol ?? 0;
    const areaHa = st?.area_ha ?? 0;
    if (idx === 0) {
      return {
        idx,
        corte: corte.corte,
        anio: corte.anio,
        titulo: corte.titulo,
        manzanas,
        areaHa,
        deltaManzanas: null,
        deltaHa: null,
        pctArea: null,
        anioAnterior: null,
      };
    }
    const prev = cortes[idx - 1];
    const stPrev = prev.stats["012"];
    const prevManzanas = stPrev?.n_pol ?? 0;
    const prevAreaHa = stPrev?.area_ha ?? 0;
    const deltaManzanas = manzanas - prevManzanas;
    const deltaHa = areaHa - prevAreaHa;
    const pctArea = prevAreaHa > 0 ? (deltaHa / prevAreaHa) * 100 : null;
    return {
      idx,
      corte: corte.corte,
      anio: corte.anio,
      titulo: corte.titulo,
      manzanas,
      areaHa,
      deltaManzanas,
      deltaHa,
      pctArea,
      anioAnterior: prev.anio,
    };
  });
}

export function calcularDeltaEntreCortes(
  actual: CorteMeta,
  referencia: CorteMeta,
): { deltaManzanas: number; deltaHa: number; pctArea: number | null } {
  const stA = actual.stats["012"];
  const stR = referencia.stats["012"];
  const manzanasA = stA?.n_pol ?? 0;
  const manzanasR = stR?.n_pol ?? 0;
  const haA = stA?.area_ha ?? 0;
  const haR = stR?.area_ha ?? 0;
  return {
    deltaManzanas: manzanasA - manzanasR,
    deltaHa: haA - haR,
    pctArea: haR > 0 ? ((haA - haR) / haR) * 100 : null,
  };
}

export function formatearSigno(valor: number, decimales = 0): string {
  const abs = Math.abs(valor);
  const texto = new Intl.NumberFormat("es-MX", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  }).format(abs);
  if (valor > 0) return `+${texto}`;
  if (valor < 0) return `−${texto}`;
  return texto;
}
