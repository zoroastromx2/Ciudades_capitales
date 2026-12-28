"use client";

import { useMemo, useState } from "react";
import { calcularSerieCrecimiento, formatearSigno } from "@/lib/crecimiento";
import type { CorteMeta } from "@/lib/tipos";

interface Props {
  cortes: readonly CorteMeta[];
  idxActivo: number;
  onSeleccionarCorte: (idx: number) => void;
}

const formato = new Intl.NumberFormat("es-MX");
const formato1 = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 });

export default function GraficaCrecimiento({
  cortes,
  idxActivo,
  onSeleccionarCorte,
}: Props) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const serie = useMemo(() => calcularSerieCrecimiento(cortes), [cortes]);

  if (serie.length === 0) return null;

  const actual = serie[idxActivo] ?? serie[0];
  const vista = hoverIdx !== null && serie[hoverIdx] ? serie[hoverIdx] : actual;

  const ancho = 264;
  const alto = 68;
  const padX = 10;
  const padTop = 8;
  const padBottom = 14;
  const utilW = ancho - padX * 2;
  const utilH = alto - padTop - padBottom;
  const maxArea = Math.max(1, ...serie.map((p) => p.areaHa));

  const coords = serie.map((p, i) => {
    const x =
      serie.length === 1 ? ancho / 2 : padX + (i / (serie.length - 1)) * utilW;
    const y = padTop + utilH - (p.areaHa / maxArea) * utilH;
    return { x, y, punto: p };
  });

  const lineaPath = coords
    .map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");
  const baseY = padTop + utilH;
  const areaPath =
    coords.length > 1
      ? `${lineaPath} L${coords[coords.length - 1].x.toFixed(1)},${baseY.toFixed(1)} L${coords[0].x.toFixed(1)},${baseY.toFixed(1)} Z`
      : "";

  return (
    <div className="grafica-crecimiento" aria-label="Evolución histórica de manzanas y hectáreas">
      {actual.deltaManzanas !== null && actual.deltaHa !== null && actual.anioAnterior ? (
        <p id="resumen-delta" className="resumen-delta">
          <span className="delta-valor">
            {formatearSigno(actual.deltaManzanas)} manzanas ·{" "}
            {formatearSigno(actual.deltaHa, 1)} ha
          </span>
          {actual.pctArea !== null ? (
            <span className="delta-pct">
              {" "}
              ({formatearSigno(actual.pctArea, 0)}%)
            </span>
          ) : null}
          <span className="delta-ref"> vs {actual.anioAnterior}</span>
        </p>
      ) : (
        <p id="resumen-delta" className="resumen-delta delta-inicial">
          Primer corte registrado de la serie
        </p>
      )}

      <div className="grafica-svg-wrap">
        <svg
          viewBox={`0 0 ${ancho} ${alto}`}
          className="grafica-svg"
          role="img"
          aria-label={`Gráfica de crecimiento en hectáreas de ${serie[0].anio} a ${serie[serie.length - 1].anio}`}
        >
          <line
            x1={padX}
            y1={baseY}
            x2={ancho - padX}
            y2={baseY}
            className="grafica-eje"
          />
          {areaPath ? <path d={areaPath} className="grafica-area" /> : null}
          {coords.length > 1 ? <path d={lineaPath} className="grafica-linea" /> : null}
          {coords.map(({ x, y, punto }) => {
            const esActivo = punto.idx === idxActivo;
            const esHover = punto.idx === hoverIdx;
            return (
              <g
                key={punto.corte}
                className="grafica-nodo"
                role="button"
                tabIndex={0}
                aria-label={`Ir a ${punto.anio}: ${formato.format(punto.manzanas)} manzanas, ${formato1.format(punto.areaHa)} hectáreas`}
                aria-current={esActivo ? "step" : undefined}
                onClick={() => onSeleccionarCorte(punto.idx)}
                onMouseEnter={() => setHoverIdx(punto.idx)}
                onMouseLeave={() => setHoverIdx(null)}
                onFocus={() => setHoverIdx(punto.idx)}
                onBlur={() => setHoverIdx(null)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    e.stopPropagation();
                    onSeleccionarCorte(punto.idx);
                  }
                }}
              >
                <rect
                  x={x - 10}
                  y={0}
                  width={20}
                  height={alto}
                  fill="transparent"
                />
                {esActivo ? (
                  <line
                    x1={x}
                    y1={padTop}
                    x2={x}
                    y2={baseY}
                    className="grafica-guia"
                  />
                ) : null}
                <circle
                  cx={x}
                  cy={y}
                  r={esActivo ? 4.4 : esHover ? 3.8 : 2.6}
                  className={esActivo ? "grafica-punto activo" : "grafica-punto"}
                />
                {punto.idx === 0 ||
                punto.idx === serie.length - 1 ||
                esActivo ? (
                  <text
                    x={x}
                    y={alto - 2}
                    textAnchor={
                      punto.idx === 0
                        ? "start"
                        : punto.idx === serie.length - 1
                          ? "end"
                          : "middle"
                    }
                    className={esActivo ? "grafica-etiqueta activa" : "grafica-etiqueta"}
                  >
                    {punto.anio}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>
      <p className="grafica-pie">
        <span>
          {vista.anio}: {formato.format(vista.manzanas)} manz. ·{" "}
          {formato1.format(vista.areaHa)} ha
        </span>
        <span className="grafica-pista">Clic en punto para saltar</span>
      </p>
    </div>
  );
}
