import { describe, expect, it, vi } from "vitest";
import { aplicarCamara, leerCamara, type CamaraEstado } from "./camara";

function mapaFalso(inicial: CamaraEstado) {
  const centro = { lng: inicial.center[0], lat: inicial.center[1] };
  return {
    getCenter: () => centro,
    getZoom: () => inicial.zoom,
    getPitch: () => inicial.pitch,
    getBearing: () => inicial.bearing,
    jumpTo: vi.fn(),
  };
}

describe("sincronización de cámara", () => {
  it("lee la cámara y solo aplica cambios distintos", () => {
    const inicial: CamaraEstado = {
      center: [-102.3, 21.88],
      zoom: 13,
      pitch: 0,
      bearing: 0,
    };
    const falso = mapaFalso(inicial);
    const map = falso as unknown as Parameters<typeof leerCamara>[0];

    expect(leerCamara(map)).toEqual(inicial);
    expect(aplicarCamara(map, inicial)).toBe(false);
    expect(falso.jumpTo).not.toHaveBeenCalled();

    const destino: CamaraEstado = { ...inicial, pitch: 55, bearing: -15 };
    expect(aplicarCamara(map, destino)).toBe(true);
    expect(falso.jumpTo).toHaveBeenCalledWith({
      center: destino.center,
      zoom: destino.zoom,
      pitch: destino.pitch,
      bearing: destino.bearing,
    });
  });
});
