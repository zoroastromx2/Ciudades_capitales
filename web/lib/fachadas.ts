// Ideas adaptadas de Tiltshift (https://github.com/tiltshift-maps/tiltshift),
// src/gl/facades.ts. Copyright (c) 2026 Tiltshift contributors. MIT; ver THIRD_PARTY_NOTICES.md.
import type { EpocaEdificios } from "./edificios";

export function estiloNumerico(epoca: EpocaEdificios): number {
  switch (epoca) {
    case "colonial":
      return 0;
    case "tradicional":
      return 1;
    case "moderno":
      return 2;
    case "contemporaneo":
      return 3;
  }
}

export interface UniformesFachada {
  uEpoca: { value: number };
  uAlturaPiso: { value: number };
}

export function crearUniformesFachada(): UniformesFachada {
  return { uEpoca: { value: 0 }, uAlturaPiso: { value: 3 } };
}

export const FACHADAS_FRAGMENT_CODE = `
        float sfPared = 1.0 - smoothstep(0.35, 0.65, abs(vNormalLocal.z));
        float sfAltura = vPosLocal.z - vFachada.y;
        if (sfPared > 0.01 && vFachada.z > 0.05 && sfAltura >= 0.0) {
          float sfAlturaPiso = max(uAlturaPiso, 0.001);
          float sfAncho = 0.36;
          float sfAlto = 0.62;
          float sfModulo = 2.4;
          vec3 sfVidrio = vec3(0.075, 0.095, 0.105);
          if (uEpoca == 1) {
            sfAncho = 0.46; sfAlto = 0.56; sfModulo = 2.7;
            sfVidrio = vec3(0.085, 0.12, 0.14);
          } else if (uEpoca == 2) {
            sfAncho = 0.62; sfAlto = 0.55; sfModulo = 2.2;
            sfVidrio = vec3(0.09, 0.15, 0.18);
          } else if (uEpoca >= 3) {
            sfAncho = 0.68; sfAlto = 0.58; sfModulo = 2.1;
            sfVidrio = vec3(0.095, 0.155, 0.185);
          }
          float sfRel = sfAltura / sfAlturaPiso;
          float sfPisoActual = floor(sfRel);
          float sfPisos = vFachada.z / sfAlturaPiso;
          bool sfLocal = uEpoca > 0 && sfPisos >= 1.5 && sfPisoActual < 0.5;
          if (sfLocal) {
            sfAncho = uEpoca == 1 ? 0.62 : (uEpoca == 2 ? 0.74 : 0.80);
            sfAlto = 0.70;
          }
          float sfCoordH = abs(vNormalLocal.x) > abs(vNormalLocal.y) ? vPosLocal.y : vPosLocal.x;
          float sfH = (sfCoordH + vFachada.x * 5.3) / sfModulo;
          float sfV = sfRel + vFachada.x * 0.37;
          float sfFh = fract(sfH);
          float sfFv = fract(sfV);
          float sfDh = fwidth(sfH);
          float sfDv = fwidth(sfV);
          vec2 sfBorde = vec2(sfAncho * 0.5, sfAlto * 0.5);
          vec2 sfDist = sfBorde - abs(vec2(sfFh - 0.5, sfFv - 0.5));
          float sfAaH = max(sfDh * 0.5, 1e-4);
          float sfAaV = max(sfDv * 0.5, 1e-4);
          float sfMascara = smoothstep(-sfAaH, sfAaH, sfDist.x) * smoothstep(-sfAaV, sfAaV, sfDist.y);
          float sfCobertura = sfAncho * sfAlto;
          float sfFino = 1.0 - smoothstep(0.18, 0.58, max(sfDh, sfDv));
          float sfVentana = mix(sfCobertura, sfMascara, sfFino);
          float sfMarco = smoothstep(-sfAaH * 2.2, sfAaH * 2.2, sfDist.x)
            * smoothstep(-sfAaV * 2.2, sfAaV * 2.2, sfDist.y) - sfMascara;
          sfMarco = clamp(sfMarco, 0.0, 1.0);
          float sfLuz = 0.82 + 0.30 * vFachada.x + 0.08 * sin(sfCoordH * 0.37 + sfV * 1.7);
          vec3 sfTinte = sfVidrio * sfLuz;
          sfTinte += sfVidrio * 0.25 * smoothstep(0.15, 0.0, abs(sfFv - 0.72)) * sfFino;
          diffuseColor.rgb = mix(diffuseColor.rgb, sfTinte, sfVentana * 0.82);
          diffuseColor.rgb *= 1.0 - 0.10 * sfMarco * sfFino;
        }`;
