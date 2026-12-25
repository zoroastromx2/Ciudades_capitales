// Ideas adaptadas de Tiltshift (https://github.com/tiltshift-maps/tiltshift),
// src/gl/light.ts. Copyright (c) 2026 Tiltshift contributors. MIT; ver THIRD_PARTY_NOTICES.md.

export type VectorLuz = { x: number; y: number; z: number };

export interface CentroLuz {
  x: number;
  y: number;
  z: number;
  derecha: [number, number, number];
  arriba: [number, number, number];
  texel: number;
}

function baseLuz(sol: VectorLuz): {
  direccion: [number, number, number];
  derecha: [number, number, number];
  arriba: [number, number, number];
} {
  const largo = Math.hypot(sol.x, sol.y, sol.z) || 1;
  const sx = sol.x / largo;
  const sy = sol.y / largo;
  const sz = sol.z / largo;
  const horizontal = Math.hypot(sx, sy);
  if (horizontal < 1e-6) {
    return {
      direccion: [sx, sy, sz],
      derecha: [1, 0, 0],
      arriba: [0, 1, 0],
    };
  }
  return {
    direccion: [sx, sy, sz],
    derecha: [-sy / horizontal, sx / horizontal, 0],
    arriba: [(-sx * sz) / horizontal, (-sy * sz) / horizontal, horizontal],
  };
}

export function cuantizarCentroLuz(
  centro: VectorLuz,
  sol: VectorLuz,
  ancho: number,
  resolucion: number,
): CentroLuz {
  const { direccion, derecha, arriba } = baseLuz(sol);
  const texel = ancho > 0 && resolucion > 0 ? ancho / resolucion : 1;
  const proyectar = (eje: [number, number, number]) =>
    centro.x * eje[0] + centro.y * eje[1] + centro.z * eje[2];
  const pr = proyectar(derecha);
  const pu = proyectar(arriba);
  const pd = proyectar(direccion);
  const dr = Math.round(pr / texel) * texel - pr;
  const du = Math.round(pu / texel) * texel - pu;
  const dd = Math.round(pd / texel) * texel - pd;
  return {
    x: centro.x + derecha[0] * dr + arriba[0] * du + direccion[0] * dd,
    y: centro.y + derecha[1] * dr + arriba[1] * du + direccion[1] * dd,
    z: centro.z + derecha[2] * dr + arriba[2] * du + direccion[2] * dd,
    derecha,
    arriba,
    texel,
  };
}

export const INTERVALO_SOMBRA_MS = 100;

export class ControlSombra {
  private lugar = "";
  private contenido = "";
  private estampa = -Infinity;
  tarde = false;

  debeActualizar(
    lugar: string,
    contenido: string,
    ahoraMs: number,
    moviendo: boolean,
  ): boolean {
    this.tarde = false;
    if (lugar === this.lugar && contenido === this.contenido) return false;
    if (moviendo && ahoraMs - this.estampa < INTERVALO_SOMBRA_MS) {
      this.tarde = true;
      return false;
    }
    this.lugar = lugar;
    this.contenido = contenido;
    this.estampa = ahoraMs;
    return true;
  }

  reiniciar(): void {
    this.lugar = "";
    this.contenido = "";
    this.estampa = -Infinity;
    this.tarde = false;
  }
}
