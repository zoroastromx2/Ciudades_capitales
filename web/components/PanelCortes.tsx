"use client";

import { useId } from "react";
import type { CorteMeta, Meta } from "@/lib/tipos";
import { EXAGERACION_MAX, EXAGERACION_MIN } from "@/lib/mercator";

interface Props {
  meta: Meta;
  corteMeta: CorteMeta;
  idx: number;
  cargando: boolean;
  reproduciendo: boolean;
  vista3D: boolean;
  exageracion: number;
  hayRelieve: boolean;
  mostrarMapaBase: boolean;
  onCambiarCorte: (idx: number) => void;
  onPlay: () => void;
  onCambiarVista3D: () => void;
  onCambiarExageracion: (valor: number) => void;
  onReencuadrar: () => void;
  onCambiarFondo: (mapaBase: boolean) => void;
}

const formato = new Intl.NumberFormat("es-MX");
const formato1 = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 });

export default function PanelCortes({
  meta,
  corteMeta,
  idx,
  cargando,
  reproduciendo,
  vista3D,
  exageracion,
  hayRelieve,
  mostrarMapaBase,
  onCambiarCorte,
  onPlay,
  onCambiarVista3D,
  onCambiarExageracion,
  onReencuadrar,
  onCambiarFondo,
}: Props) {
  const sliderId = useId();
  const exagId = useId();
  const titulo = corteMeta.titulo || meta.ciudad;
  const st = corteMeta.stats["012"];
  const rango = `${meta.cortes[0].anio}–${meta.cortes[meta.cortes.length - 1].anio}`;
  const indice = idx + 1;

  return (
    <aside id="panel" aria-label="Controles del mapa">
      <header className="cabecera">
        <p className="eyebrow">SIHCA · {meta.ciudad}</p>
        <h1 id="titulo-corte" className={titulo.length > 26 ? "titulo-largo" : undefined}>
          {titulo}
        </h1>
        <p className="subtitulo">Crecimiento urbano · {rango}</p>
      </header>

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
          value={idx}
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
            disabled={idx === 0}
            onClick={() => onCambiarCorte(idx - 1)}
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
            disabled={idx === meta.cortes.length - 1}
            onClick={() => onCambiarCorte(idx + 1)}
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
            Exageración 3D <span id="valor-exageracion">{exageracion.toFixed(1)}×</span>
          </label>
          <input
            id="slider-exageracion"
            type="range"
            min={EXAGERACION_MIN}
            max={EXAGERACION_MAX}
            step={0.1}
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
      </section>

      <footer className="pie">
        Histórico: SIHCA · Relieve: Copernicus GLO-30 · Mapa base: © OpenStreetMap contributors
      </footer>
    </aside>
  );
}
