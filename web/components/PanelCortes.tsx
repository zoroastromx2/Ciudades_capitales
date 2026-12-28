"use client";

import { useEffect, useId, useRef, useState } from "react";
import BuscadorHistorico from "@/components/BuscadorHistorico";
import DialogoFuentes from "@/components/DialogoFuentes";
import GraficaCrecimiento from "@/components/GraficaCrecimiento";
import type { EntradaBusqueda } from "@/lib/busqueda";
import type { CiudadResumen, CorteMeta, Meta } from "@/lib/tipos";
import { EXAGERACION_MAX, EXAGERACION_MIN } from "@/lib/mercator";
import type { Tema } from "@/lib/tema";
import { FACTOR_RELIEVE_MAX, FACTOR_RELIEVE_MIN } from "@/lib/terreno";
import { urlConCiudad } from "@/lib/urlCiudad";

interface Props {
  ciudades: CiudadResumen[];
  ciudadSeleccionada: string;
  onCambiarCiudad: (id: string) => void;
  meta: Meta;
  corteMeta: CorteMeta;
  idx: number;
  indiceSlider: number;
  cargando: boolean;
  reproduciendo: boolean;
  vista3D: boolean;
  exageracion: number;
  factorRelieve: number;
  hayRelieve: boolean;
  mostrarMapaBase: boolean;
  tema: Tema;
  onAlternarTema: () => void;
  busqueda: readonly EntradaBusqueda[];
  onSeleccionarBusqueda: (entrada: EntradaBusqueda) => void;
  onCambiarCorte: (idx: number) => void;
  onPlay: () => void;
  onCambiarVista3D: () => void;
  onCambiarExageracion: (valor: number) => void;
  onCambiarFactorRelieve: (valor: number) => void;
  onReencuadrar: () => void;
  onCambiarFondo: (mapaBase: boolean) => void;
}

const formato = new Intl.NumberFormat("es-MX");
const formato1 = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 });
const formatoFactor = (valor: number) =>
  `${Number.isInteger(valor) ? valor.toFixed(0) : valor.toFixed(1)}×`;

export default function PanelCortes({
  ciudades,
  ciudadSeleccionada,
  onCambiarCiudad,
  meta,
  corteMeta,
  idx,
  indiceSlider,
  cargando,
  reproduciendo,
  vista3D,
  exageracion,
  factorRelieve,
  hayRelieve,
  mostrarMapaBase,
  tema,
  onAlternarTema,
  busqueda,
  onSeleccionarBusqueda,
  onCambiarCorte,
  onPlay,
  onCambiarVista3D,
  onCambiarExageracion,
  onCambiarFactorRelieve,
  onReencuadrar,
  onCambiarFondo,
}: Props) {
  const sliderId = useId();
  const exagId = useId();
  const relieveId = useId();
  const [copiadoId, setCopiadoId] = useState<string | null>(null);
  const copiaTimerRef = useRef<number | null>(null);
  const titulo = corteMeta.titulo || meta.ciudad;
  const st = corteMeta.stats["012"];
  const rango = `${meta.cortes[0].anio}–${meta.cortes[meta.cortes.length - 1].anio}`;
  const indice = idx + 1;
  const copiado = copiadoId === ciudadSeleccionada;

  useEffect(() => {
    return () => {
      if (copiaTimerRef.current !== null) {
        window.clearTimeout(copiaTimerRef.current);
        copiaTimerRef.current = null;
      }
    };
  }, []);

  const copiarEnlace = async () => {
    const ciudad = ciudades.find((c) => c.id === ciudadSeleccionada);
    if (!ciudad) return;
    const url = urlConCiudad(window.location.href, ciudad);
    try {
      if (!navigator.clipboard?.writeText) throw new Error("clipboard no disponible");
      await navigator.clipboard.writeText(url);
      setCopiadoId(ciudadSeleccionada);
      if (copiaTimerRef.current !== null) window.clearTimeout(copiaTimerRef.current);
      copiaTimerRef.current = window.setTimeout(() => {
        setCopiadoId(null);
        copiaTimerRef.current = null;
      }, 1800);
    } catch {
      window.prompt("Copia el enlace de la ciudad:", url);
    }
  };

  return (
    <aside id="panel" aria-label="Controles del mapa">
      <header className="cabecera">
        <div className="cabecera-fila">
          <p className="eyebrow">SIHCA · {meta.ciudad}</p>
          <button
            id="btn-tema"
            type="button"
            className="btn-tema"
            aria-pressed={tema === "oscuro"}
            aria-label={tema === "oscuro" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
            title={tema === "oscuro" ? "Cambiar a tema claro (Papel)" : "Cambiar a tema oscuro (Tinta)"}
            onClick={onAlternarTema}
          >
            {tema === "oscuro" ? (
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2m-7.07-17.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2m-15.66 5.66-1.41 1.41m14.14-14.14-1.41 1.41" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
              </svg>
            )}
            <span>{tema === "oscuro" ? "Papel" : "Tinta"}</span>
          </button>
        </div>
        <div className="selector-fila">
          <label className="selector-ciudad" htmlFor="selector-ciudad">
            <span>Ciudad</span>
            <select
              id="selector-ciudad"
              value={ciudadSeleccionada}
              onChange={(e) => onCambiarCiudad(e.target.value)}
              aria-label="Elegir ciudad"
            >
              {ciudades.map((ciudad) => (
                <option key={ciudad.id} value={ciudad.id}>
                  {ciudad.nombre}
                </option>
              ))}
            </select>
          </label>
          <button
            id="btn-copiar-enlace"
            type="button"
            className="btn-enlace"
            aria-label={`Copiar enlace de ${meta.ciudad}`}
            title="Copiar enlace de esta ciudad"
            onClick={() => void copiarEnlace()}
          >
            {copiado ? "Copiado" : "Copiar enlace"}
          </button>
        </div>
        <h1 id="titulo-corte" className={titulo.length > 26 ? "titulo-largo" : undefined}>
          {titulo}
        </h1>
        <p className="subtitulo">Crecimiento urbano · {rango}</p>
      </header>

      <BuscadorHistorico
        key={meta.localidad}
        entradas={busqueda}
        capas={meta.capas}
        onSeleccionar={onSeleccionarBusqueda}
      />

      <section className="tiempo" aria-label="Línea de tiempo">
        <div className="anio-fila">
          <span id="anio" className="anio">
            {corteMeta.anio}
          </span>
          <span id="corte-indice" className="corte-indice">
            {cargando ? "Cargando…" : `Corte ${indice} de ${meta.cortes.length}`}
          </span>
        </div>
        <label htmlFor={sliderId} className="sr-only">
          Corte histórico
        </label>
        <input
          id="slider"
          type="range"
          min={0}
          max={meta.cortes.length - 1}
          step={1}
          value={indiceSlider}
          onChange={(e) => onCambiarCorte(Number(e.target.value))}
          aria-label="Corte histórico"
        />
        <div className="escala-anios">
          <span>{meta.cortes[0].anio}</span>
          <span>{meta.cortes[meta.cortes.length - 1].anio}</span>
        </div>
        <div className="botones">
          <button
            id="btn-prev"
            type="button"
            aria-label="Corte anterior"
            title="Corte anterior"
            disabled={indiceSlider === 0}
            onClick={() => onCambiarCorte(indiceSlider - 1)}
          >
            ‹
          </button>
          <button
            id="btn-play"
            type="button"
            aria-label={reproduciendo ? "Pausar" : "Reproducir"}
            title={reproduciendo ? "Pausar" : "Reproducir"}
            onClick={onPlay}
          >
            {reproduciendo ? "❚❚ Pausar" : "▶ Reproducir"}
          </button>
          <button
            id="btn-next"
            type="button"
            aria-label="Corte siguiente"
            title="Corte siguiente"
            disabled={indiceSlider === meta.cortes.length - 1}
            onClick={() => onCambiarCorte(indiceSlider + 1)}
          >
            ›
          </button>
        </div>
      </section>

      <section className="resumen" aria-live="polite" aria-label="Resumen de manzanas">
        <p className="resumen-titulo">Manzanas en {corteMeta.anio}</p>
        <p className="resumen-dato">
          <strong id="resumen-manzanas">{st ? formato.format(st.n_pol) : "—"}</strong>{" "}
          <span id="resumen-ha">{st ? `· ${formato1.format(st.area_ha)} ha` : ""}</span>
        </p>
        <GraficaCrecimiento
          cortes={meta.cortes}
          idxActivo={idx}
          onSeleccionarCorte={onCambiarCorte}
        />
      </section>

      <section className="vista" aria-label="Controles de vista 3D">
        <div className="vista-botones">
          <button
            id="btn-3d"
            type="button"
            className={vista3D ? "activo" : undefined}
            aria-pressed={vista3D}
            aria-label={vista3D ? "Volver a vista cenital" : "Inclinar vista 3D"}
            title={vista3D ? "Volver a vista cenital" : "Inclinar vista 3D"}
            onClick={onCambiarVista3D}
          >
            {vista3D ? "2D" : "3D"}
          </button>
          <button
            id="btn-reencuadrar"
            type="button"
            aria-label="Reencuadrar mapa"
            title="Reencuadrar mapa"
            onClick={onReencuadrar}
          >
            Reencuadrar
          </button>
        </div>
        <div className="exageracion">
          <label htmlFor={exagId}>
            Exageración 3D <span id="valor-exageracion">{exageracion.toFixed(2)}×</span>
          </label>
          <input
            id="slider-exageracion"
            type="range"
            min={EXAGERACION_MIN}
            max={EXAGERACION_MAX}
            step={0.05}
            value={exageracion}
            onChange={(e) => onCambiarExageracion(Number(e.target.value))}
            aria-label="Exageración vertical 3D"
          />
        </div>
      </section>

      <section className="contexto" aria-label="Capas de contexto">
        <h2>Contexto</h2>
        <label className="capa">
          <input
            id="chk-relieve"
            type="checkbox"
            checked={hayRelieve && !mostrarMapaBase}
            disabled={!hayRelieve}
            onChange={(e) => onCambiarFondo(e.target.checked ? false : true)}
          />
          <span className="muestra muestra-relieve" />
          <span className="capa-nombre">Relieve</span>
          <span className="capa-n">Hillshade</span>
        </label>
        <label className="capa">
          <input
            id="chk-mapa-base"
            type="checkbox"
            checked={mostrarMapaBase}
            onChange={(e) => onCambiarFondo(e.target.checked)}
          />
          <span className="muestra muestra-mapa-base" />
          <span className="capa-nombre">Mapa base</span>
          <span className="capa-n">OSM</span>
        </label>
        <div className={`exageracion${mostrarMapaBase || !hayRelieve ? " deshabilitado" : ""}`}>
          <label htmlFor={relieveId}>
            Exageración del relieve <span id="valor-relieve">{formatoFactor(factorRelieve)}</span>
          </label>
          <input
            id="slider-relieve"
            type="range"
            min={FACTOR_RELIEVE_MIN}
            max={FACTOR_RELIEVE_MAX}
            step={0.5}
            value={factorRelieve}
            disabled={mostrarMapaBase || !hayRelieve}
            onChange={(e) => onCambiarFactorRelieve(Number(e.target.value))}
            aria-label="Exageración vertical del relieve"
          />
        </div>
      </section>

      <footer className="pie">
        <span>
          Histórico: SIHCA · Edificios: simulación ilustrativa · Relieve: Copernicus GLO-30 · Mapa base: © OpenStreetMap contributors
        </span>
        <DialogoFuentes />
      </footer>
    </aside>
  );
}
