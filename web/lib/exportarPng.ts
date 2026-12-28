import type { Tema } from "./tema";
import { slugCiudad } from "./urlCiudad";

export interface OpcionesExportarPng {
  canvasMapa: HTMLCanvasElement;
  contenedorEtiquetas: HTMLElement | null;
  ciudad: string;
  anio: string;
  tituloCorte: string;
  tema: Tema;
}

export function nombreArchivoPng(ciudad: string, anio: string): string {
  const slug = slugCiudad(ciudad) || "ciudad";
  const anioLimpio = anio.replace(/[^0-9a-zA-Z-]+/g, "");
  return `sihca-${slug}-${anioLimpio || "vista"}.png`;
}

export function exportarMapaPng({
  canvasMapa,
  contenedorEtiquetas,
  ciudad,
  anio,
  tituloCorte,
  tema,
}: OpcionesExportarPng): string {
  const ancho = canvasMapa.width;
  const alto = canvasMapa.height;
  const rect = canvasMapa.getBoundingClientRect();
  const escalaX = rect.width > 0 ? ancho / rect.width : 1;
  const escalaY = rect.height > 0 ? alto / rect.height : 1;

  const salida = document.createElement("canvas");
  salida.width = ancho;
  salida.height = alto;
  const ctx = salida.getContext("2d");
  if (!ctx) throw new Error("No se pudo crear el lienzo de exportación.");

  const oscuro = tema === "oscuro";
  ctx.fillStyle = oscuro ? "#181512" : "#e8e5db";
  ctx.fillRect(0, 0, ancho, alto);
  ctx.drawImage(canvasMapa, 0, 0, ancho, alto);

  // Subtle atmospheric vignette matching the viewport.
  const grad = ctx.createRadialGradient(
    ancho * 0.5,
    alto * 0.25,
    Math.min(ancho, alto) * 0.22,
    ancho * 0.5,
    alto * 0.5,
    Math.max(ancho, alto) * 0.72,
  );
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(
    1,
    oscuro ? "rgba(10, 8, 6, 0.36)" : "rgba(140, 152, 154, 0.16)",
  );
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, ancho, alto);

  // Draw visible DOM labels aligned with their rendered screen boxes.
  if (contenedorEtiquetas) {
    const etiquetas = contenedorEtiquetas.querySelectorAll<HTMLElement>(".etiqueta-mapa");
    for (const el of etiquetas) {
      if (el.style.display === "none" || el.style.visibility === "hidden") continue;
      if (el.dataset.oculta === "1") continue;
      const texto = el.textContent?.trim();
      if (!texto) continue;
      const eRect = el.getBoundingClientRect();
      if (eRect.width <= 0 || eRect.height <= 0) continue;
      const cx = (eRect.left - rect.left + eRect.width / 2) * escalaX;
      const cy = (eRect.top - rect.top + eRect.height / 2) * escalaY;
      const estilo = window.getComputedStyle(el);
      const fontPx = Math.max(8, parseFloat(estilo.fontSize || "11") * escalaY);
      const esInsignia = el.classList.contains("etiqueta-insignia");
      const rotDeg = el.dataset.rotacionBase
        ? parseFloat(el.style.transform.match(/rotate\(([-\d.]+)deg\)/)?.[1] ?? "0")
        : 0;

      ctx.save();
      ctx.translate(cx, cy);
      if (Number.isFinite(rotDeg) && rotDeg !== 0 && !esInsignia) {
        ctx.rotate((rotDeg * Math.PI) / 180);
      }
      ctx.font = `${esInsignia ? 700 : 600} ${fontPx.toFixed(1)}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (esInsignia) {
        const padX = 8 * escalaX;
        const maxW = 196 * escalaX;
        const w = Math.min(maxW, eRect.width * escalaX || ctx.measureText(texto).width + padX * 2);
        const h = eRect.height * escalaY;
        const r = Math.min(6 * escalaX, h / 2);
        const acento = estilo.getPropertyValue("--acento-etiqueta").trim() || "#b5532f";
        ctx.fillStyle = oscuro ? "rgba(239, 232, 218, 0.94)" : "rgba(31, 35, 38, 0.92)";
        ctx.beginPath();
        ctx.roundRect(-w / 2, -h / 2, w, h, r);
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = acento;
        ctx.fillRect(-w / 2, -h / 2, Math.max(2, 3 * escalaX), h);
        ctx.beginPath();
        ctx.rect(-w / 2 + 4 * escalaX, -h / 2, Math.max(0, w - 8 * escalaX), h);
        ctx.clip();
        ctx.fillStyle = oscuro ? "#1a1511" : "#ffffff";
        ctx.fillText(texto, 0, 0, Math.max(10, w - padX * 1.6));
        ctx.restore();
      } else {
        ctx.lineWidth = Math.max(2, 3 * escalaX);
        ctx.strokeStyle = oscuro ? "rgba(20, 17, 14, 0.9)" : "rgba(255, 255, 255, 0.92)";
        ctx.lineJoin = "round";
        ctx.strokeText(texto, 0, 0);
        ctx.fillStyle = estilo.color || (oscuro ? "#efe8da" : "#2c241d");
        ctx.fillText(texto, 0, 0);
      }
      ctx.restore();
    }
  }

  // Editorial cartographic plate footer.
  const margen = Math.round(16 * escalaX);
  const pad = Math.round(12 * escalaX);
  const titulo = `${ciudad} · ${anio}`;
  const subtitulo = `${tituloCorte}  |  SIHCA · Edificios simulados ilustrativos`;
  ctx.font = `600 ${Math.round(18 * escalaY)}px Georgia, "Times New Roman", serif`;
  const wTitulo = ctx.measureText(titulo).width;
  ctx.font = `400 ${Math.round(11 * escalaY)}px "Segoe UI", system-ui, sans-serif`;
  const wSub = ctx.measureText(subtitulo).width;
  const cajaW = Math.min(ancho - margen * 2, Math.max(wTitulo, wSub) + pad * 2);
  const cajaH = Math.round(52 * escalaY);
  const cajaX = margen;
  const cajaY = alto - margen - cajaH;

  ctx.fillStyle = oscuro ? "rgba(31, 27, 23, 0.92)" : "rgba(251, 248, 241, 0.92)";
  ctx.strokeStyle = oscuro ? "#3d342b" : "#ddd2c0";
  ctx.lineWidth = Math.max(1, escalaX);
  ctx.beginPath();
  ctx.roundRect(cajaX, cajaY, cajaW, cajaH, Math.round(8 * escalaX));
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = oscuro ? "#efe8da" : "#2c241d";
  ctx.font = `600 ${Math.round(18 * escalaY)}px Georgia, "Times New Roman", serif`;
  ctx.fillText(titulo, cajaX + pad, cajaY + Math.round(9 * escalaY), cajaW - pad * 2);

  ctx.fillStyle = oscuro ? "#b3a490" : "#6b5d50";
  ctx.font = `400 ${Math.round(11 * escalaY)}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillText(subtitulo, cajaX + pad, cajaY + Math.round(31 * escalaY), cajaW - pad * 2);

  const archivo = nombreArchivoPng(ciudad, anio);
  const dataUrl = salida.toDataURL("image/png");
  const enlace = document.createElement("a");
  enlace.download = archivo;
  enlace.href = dataUrl;
  enlace.click();
  return archivo;
}
