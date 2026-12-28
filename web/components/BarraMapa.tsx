"use client";

import { useEffect } from "react";
import { calcularDeltaEntreCortes, formatearSigno } from "@/lib/crecimiento";
import type { ParadaTour } from "@/lib/recorrido";
import type { CorteMeta } from "@/lib/tipos";

interface Props {
  cortes: readonly CorteMeta[];
  idxActual: number;
  compararAbierto: boolean;
  onToggleComparar: () => void;
  fantasmaActivo: boolean;
  onToggleFantasma: () => void;
  idxComparacion: number;
  onCambiarIdxComparacion: (idx: number) => void;
  vistaDividida: boolean;
  onToggleVistaDividida: () => void;
  tourActivo: boolean;
  paradaActual: ParadaTour | null;
  idxParada: number;
  totalParadas: number;
  onToggleTour: () => void;
  onPrevParada: () => void;
  onNextParada: () => void;
  onExportarPng: () => void;
  exportando: boolean;
}

export default function BarraMapa({
  cortes,
  idxActual,
  compararAbierto,
  onToggleComparar,
  fantasmaActivo,
  onToggleFantasma,
  idxComparacion,
  onCambiarIdxComparacion,
  vistaDividida,
  onToggleVistaDividida,
  tourActivo,
  paradaActual,
  idxParada,
  totalParadas,
  onToggleTour,
  onPrevParada,
  onNextParada,
  onExportarPng,
  exportando,
}: Props) {
  const actual = cortes[idxActual];
  const referencia = cortes[idxComparacion];
  const mismoCorte = idxComparacion === idxActual;
  const delta =
    actual && referencia && !mismoCorte
      ? calcularDeltaEntreCortes(actual, referencia)
      : null;

  useEffect(() => {
    if (!compararAbierto) return;
    const alPresionar = (e: KeyboardEvent) => {
      if (e.key === "Escape") onToggleComparar();
    };
    document.addEventListener("keydown", alPresionar);
    return () => document.removeEventListener("keydown", alPresionar);
  }, [compararAbierto, onToggleComparar]);

  const hayMultiplesCortes = cortes.length > 1;

  return (
    <>
      <div className="barra-mapa" role="toolbar" aria-label="Herramientas de vista y comparación">
        <button
          id="btn-tour"
          type="button"
          className={`barra-btn${tourActivo ? " activo" : ""}`}
          aria-pressed={tourActivo}
          title="Recorrido guiado 3D (tecla T)"
          onClick={onToggleTour}
        >
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <polygon points="10 8 16 12 10 16 10 8" fill="currentColor" stroke="none" />
          </svg>
          <span>{tourActivo ? "Detener" : "Recorrido"}</span>
        </button>

        {hayMultiplesCortes ? (
          <button
            id="btn-comparar"
            type="button"
            className={`barra-btn${compararAbierto || fantasmaActivo || vistaDividida ? " activo" : ""}`}
            aria-expanded={compararAbierto}
            aria-controls="panel-comparar"
            title="Comparar cortes históricos (tecla C)"
            onClick={onToggleComparar}
          >
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <line x1="12" y1="4" x2="12" y2="20" />
            </svg>
            <span>Comparar</span>
          </button>
        ) : null}

        <button
          id="btn-exportar-png"
          type="button"
          className="barra-btn"
          disabled={exportando || vistaDividida}
          title={
            vistaDividida
              ? "Cierra la vista dividida para exportar"
              : "Exportar vista actual como PNG"
          }
          onClick={onExportarPng}
        >
          <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span>{exportando ? "Exportando…" : "PNG"}</span>
        </button>
      </div>

      {compararAbierto && hayMultiplesCortes ? (
        <section
          id="panel-comparar"
          className="panel-comparar"
          role="dialog"
          aria-label="Comparar con otro año histórico"
        >
          <header className="comparar-cabecera">
            <h2>Comparación</h2>
            <button
              type="button"
              className="panel-capas-cerrar"
              aria-label="Cerrar panel de comparación"
              onClick={onToggleComparar}
            >
              ×
            </button>
          </header>

          <label className="comparar-select">
            <span>Año de referencia</span>
            <select
              id="selector-comparacion"
              value={idxComparacion}
              onChange={(e) => onCambiarIdxComparacion(Number(e.target.value))}
            >
              {cortes.map((c, i) => (
                <option key={c.corte} value={i}>
                  {c.anio}
                  {i === idxActual ? " (actual)" : ""}
                </option>
              ))}
            </select>
          </label>

          {delta && referencia && actual ? (
            <p className="comparar-delta">
              De {referencia.anio} a {actual.anio}:{" "}
              <strong>
                {formatearSigno(delta.deltaManzanas)} manz. ·{" "}
                {formatearSigno(delta.deltaHa, 1)} ha
              </strong>
              {delta.pctArea !== null ? ` (${formatearSigno(delta.pctArea, 0)}%)` : ""}
            </p>
          ) : (
            <p className="comparar-delta">
              Elige un año distinto al corte actual para medir la diferencia.
            </p>
          )}

          <div className="comparar-opciones">
            <label className={`capa${mismoCorte ? " deshabilitado" : ""}`}>
              <input
                id="chk-huella-fantasma"
                type="checkbox"
                checked={fantasmaActivo && !mismoCorte}
                disabled={mismoCorte}
                onChange={onToggleFantasma}
              />
              <span className="muestra muestra-fantasma" />
              <span className="capa-nombre">Huella fantasma</span>
              <span className="capa-n">{referencia?.anio}</span>
            </label>
            <button
              id="btn-vista-dividida"
              type="button"
              className={`comparar-dividir${vistaDividida ? " activo" : ""}`}
              aria-pressed={vistaDividida}
              disabled={mismoCorte}
              title={mismoCorte ? "Elige un año distinto al actual para comparar" : undefined}
              onClick={onToggleVistaDividida}
            >
              {vistaDividida ? "Cerrar vista dividida" : "Abrir vista dividida"}
            </button>
          </div>
        </section>
      ) : null}

      {tourActivo && paradaActual ? (
        <aside id="tour-tarjeta" className="tour-tarjeta" aria-live="polite">
          <div className="tour-meta">
            <span className="tour-eyebrow">
              Recorrido · {idxParada + 1} / {totalParadas}
            </span>
            <div className="tour-acciones">
              <button
                type="button"
                className="tour-mini"
                aria-label="Parada anterior"
                onClick={onPrevParada}
              >
                ‹
              </button>
              <button
                type="button"
                className="tour-mini"
                aria-label="Siguiente parada"
                onClick={onNextParada}
              >
                ›
              </button>
              <button
                type="button"
                className="tour-mini"
                aria-label="Detener recorrido"
                onClick={onToggleTour}
              >
                ×
              </button>
            </div>
          </div>
          <h3>{paradaActual.titulo}</h3>
          <p>{paradaActual.descripcion}</p>
        </aside>
      ) : null}
    </>
  );
}
