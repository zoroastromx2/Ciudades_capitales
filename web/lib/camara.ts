import type { Map as MapLibreMap } from "maplibre-gl";

export interface CamaraEstado {
  center: [number, number];
  zoom: number;
  pitch: number;
  bearing: number;
}

export function leerCamara(map: MapLibreMap): CamaraEstado {
  const c = map.getCenter();
  return {
    center: [c.lng, c.lat],
    zoom: map.getZoom(),
    pitch: map.getPitch(),
    bearing: map.getBearing(),
  };
}

export function aplicarCamara(map: MapLibreMap, camara: CamaraEstado): boolean {
  const actual = leerCamara(map);
  const dif =
    Math.abs(actual.center[0] - camara.center[0]) +
    Math.abs(actual.center[1] - camara.center[1]) +
    Math.abs(actual.zoom - camara.zoom) +
    Math.abs(actual.pitch - camara.pitch) +
    Math.abs(actual.bearing - camara.bearing);
  if (dif < 1e-4) return false;
  map.jumpTo({
    center: camara.center,
    zoom: camara.zoom,
    pitch: camara.pitch,
    bearing: camara.bearing,
  });
  return true;
}

export function crearEmisorCamara(
  obtener: () => CamaraEstado | null,
  enviar: (camara: CamaraEstado) => void,
  intervaloMs = 50,
) {
  let raf = 0;
  let ultimo = 0;
  let cancelado = false;

  const emitir = () => {
    raf = 0;
    const ahora = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (ahora - ultimo < intervaloMs) {
      raf = window.requestAnimationFrame(emitir);
      return;
    }
    ultimo = ahora;
    const camara = obtener();
    if (camara) enviar(camara);
  };

  return {
    programar() {
      if (cancelado || raf) return;
      raf = window.requestAnimationFrame(emitir);
    },
    cancelar() {
      cancelado = true;
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}
