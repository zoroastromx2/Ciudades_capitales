"use client";

import { useEffect, useRef } from "react";
import type { EpocaEdificios, InfoEdificio } from "@/lib/edificios";

const NOMBRE_EPOCA: Record<EpocaEdificios, string> = {
  colonial: "Colonial",
  tradicional: "Tradicional",
  moderno: "Moderno",
  contemporaneo: "Contemporáneo",
};

interface Props {
  info: InfoEdificio;
  ciudad: string;
  anio: string;
  exageracion: number;
  onCerrar: () => void;
}

export default function FichaEdificio({ info, ciudad, anio, exageracion, onCerrar }: Props) {
  const cerrarRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const anterior =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cerrarRef.current?.focus();
    const alPresionar = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", alPresionar);
    return () => {
      window.removeEventListener("keydown", alPresionar);
      if (anterior?.isConnected) anterior.focus();
    };
  }, [onCerrar]);

  return (
    <aside
      id="ficha-edificio"
      className="ficha-edificio"
      role="dialog"
      aria-label="Ficha de edificio simulado"
    >
      <button
        ref={cerrarRef}
        type="button"
        className="ficha-cerrar"
        aria-label="Cerrar ficha del edificio"
        onClick={onCerrar}
      >
        ×
      </button>
      <p className="ficha-eyebrow">Edificio simulado</p>
      <h2>
        {info.pisos} {info.pisos === 1 ? "piso" : "pisos"} · {NOMBRE_EPOCA[info.epoca]}
      </h2>
      <p className="ficha-lugar">
        {ciudad} · {anio}
      </p>
      <dl className="ficha-datos">
        <div>
          <dt>Altura visual</dt>
          <dd>
            {info.alturaVisual.toFixed(1)} m
            <small> (exageración {exageracion.toFixed(2)}×)</small>
          </dd>
        </div>
        <div>
          <dt>Huella simulada</dt>
          <dd>{Math.round(info.areaHuellaM2)} m²</dd>
        </div>
        <div>
          <dt>Techo</dt>
          <dd>{info.techoDosAguas ? "A dos aguas" : "Plano"}</dd>
        </div>
        <div>
          <dt>Método</dt>
          <dd>Simulación procedural a partir de la manzana histórica</dd>
        </div>
      </dl>
      <p className="ficha-nota">
        Datos ilustrativos: no representan una construcción ni una altura histórica real.
      </p>
    </aside>
  );
}
