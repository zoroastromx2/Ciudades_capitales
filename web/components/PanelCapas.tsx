"use client";

import { useEffect, useRef, useState } from "react";
import { colorMuestraCapa } from "@/lib/capas";
import type { CapaMeta, StatsCapa } from "@/lib/tipos";

interface Props {
  capas: CapaMeta[];
  stats: Record<string, StatsCapa>;
  capasVisibles: ReadonlySet<string>;
  onAlternarCapa: (layer: string) => void;
  onAbrir?: () => void;
}

const formato = new Intl.NumberFormat("es-MX");

export default function PanelCapas({
  capas,
  stats,
  capasVisibles,
  onAlternarCapa,
  onAbrir,
}: Props) {
  const [abierto, setAbierto] = useState(false);
  const contenedorRef = useRef<HTMLDivElement>(null);
  const botonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!abierto) return;
    const alPresionar = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      setAbierto(false);
      botonRef.current?.focus();
    };
    const alTocarFuera = (e: PointerEvent) => {
      if (!contenedorRef.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener("keydown", alPresionar);
    document.addEventListener("pointerdown", alTocarFuera);
    return () => {
      document.removeEventListener("keydown", alPresionar);
      document.removeEventListener("pointerdown", alTocarFuera);
    };
  }, [abierto]);

  const abrir = () => {
    onAbrir?.();
    setAbierto(true);
  };

  return (
    <div className="capas-mapa" ref={contenedorRef}>
      <button
        ref={botonRef}
        id="btn-capas"
        type="button"
        className="btn-capas"
        aria-label={abierto ? "Ocultar capas" : "Mostrar capas"}
        title={abierto ? "Ocultar capas" : "Mostrar capas"}
        aria-expanded={abierto}
        aria-controls="panel-capas"
        onClick={() => {
          if (abierto) setAbierto(false);
          else abrir();
        }}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
          <path d="M12 3 3 8l9 5 9-5-9-5Z" fill="currentColor" />
          <path
            d="m3 12 9 5 9-5M3 16l9 5 9-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      <section
        id="panel-capas"
        className="panel-capas"
        role="dialog"
        aria-label="Capas del corte"
        hidden={!abierto}
      >
        <header className="capas-cabecera">
          <h2>Capas</h2>
          <span id="capas-total" className="capas-total">
            {capas.length} capas
          </span>
          <button
            id="btn-cerrar-capas"
            type="button"
            className="panel-capas-cerrar"
            aria-label="Cerrar capas"
            onClick={() => {
              setAbierto(false);
              botonRef.current?.focus();
            }}
          >
            ×
          </button>
        </header>
        <div id="capas" className="capas-lista">
          {capas.map((capa) => {
            const n = stats[capa.layer]?.n ?? 0;
            return (
              <label
                key={capa.layer}
                className="capa"
                title={`layer ${capa.layer} · ${formato.format(n)} rasgos`}
              >
                <input
                  id={`capa-${capa.layer}`}
                  data-layer={capa.layer}
                  type="checkbox"
                  checked={capasVisibles.has(capa.layer)}
                  onChange={() => onAlternarCapa(capa.layer)}
                />
                <span
                  className="muestra"
                  style={{ background: colorMuestraCapa(capa.layer, capa.color) }}
                />
                <span className="capa-nombre">{capa.nombre}</span>
                <span className="capa-n">{formato.format(n)}</span>
              </label>
            );
          })}
        </div>
      </section>
    </div>
  );
}
