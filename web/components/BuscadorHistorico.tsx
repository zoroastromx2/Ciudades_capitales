"use client";

import { useMemo, useState } from "react";
import { buscarEntradas, normalizarBusqueda, type EntradaBusqueda } from "@/lib/busqueda";

interface Props {
  entradas: readonly EntradaBusqueda[];
  capas: { layer: string; nombre: string }[];
  onSeleccionar: (entrada: EntradaBusqueda) => void;
}

const LISTA_ID = "buscador-resultados";

export default function BuscadorHistorico({ entradas, capas, onSeleccionar }: Props) {
  const [consulta, setConsulta] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const resultados = useMemo(
    () => buscarEntradas(entradas, consulta),
    [entradas, consulta],
  );
  const nombresCapa = useMemo(
    () => new Map(capas.map((c) => [c.layer, c.nombre])),
    [capas],
  );
  const consultaNormalizada = normalizarBusqueda(consulta);
  const mostrarLista = abierto && consultaNormalizada.length > 0;
  const indiceActivo = Math.min(activo, Math.max(0, resultados.length - 1));

  const elegir = (entrada: EntradaBusqueda) => {
    onSeleccionar(entrada);
    setConsulta("");
    setAbierto(false);
    setActivo(0);
  };

  return (
    <div
      className="buscador-historico"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setAbierto(false);
      }}
    >
      <label htmlFor="buscador-historico" className="sr-only">
        Buscar lugares, calles o barrios
      </label>
      <input
        id="buscador-historico"
        type="search"
        value={consulta}
        placeholder="Buscar lugares, calles o barrios"
        autoComplete="off"
        role="combobox"
        aria-expanded={mostrarLista}
        aria-controls={LISTA_ID}
        aria-activedescendant={
          mostrarLista && resultados[indiceActivo]
            ? `${LISTA_ID}-${indiceActivo}`
            : undefined
        }
        aria-autocomplete="list"
        onChange={(e) => {
          setConsulta(e.target.value);
          setAbierto(true);
          setActivo(0);
        }}
        onFocus={() => {
          if (consultaNormalizada) setAbierto(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            if (!abierto) {
              if (consultaNormalizada) {
                setAbierto(true);
                setActivo(0);
              }
            } else {
              setActivo((i) => Math.max(0, Math.min(resultados.length - 1, i + 1)));
            }
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (!abierto) {
              if (consultaNormalizada) {
                setAbierto(true);
                setActivo((i) => Math.min(i, Math.max(0, resultados.length - 1)));
              }
            } else {
              setActivo((i) => Math.max(0, Math.min(resultados.length - 1, i - 1)));
            }
          } else if (e.key === "Enter") {
            if (mostrarLista && resultados[indiceActivo]) {
              e.preventDefault();
              elegir(resultados[indiceActivo]);
            }
          } else if (e.key === "Escape") {
            e.preventDefault();
            setAbierto(false);
          }
        }}
      />
      {mostrarLista ? (
        <ul id={LISTA_ID} className="buscador-resultados" role="listbox">
          {resultados.length ? (
            resultados.map((entrada, i) => (
              <li
                key={`${entrada[0]}-${entrada[1]}-${entrada[3]}-${entrada[4]}-${entrada[5]}`}
                id={`${LISTA_ID}-${i}`}
                role="option"
                aria-selected={i === indiceActivo}
                className={`buscador-resultado${i === indiceActivo ? " activo" : ""}`}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActivo(i)}
                onClick={() => elegir(entrada)}
              >
                <span>{entrada[0]}</span>
                <small>
                  {entrada[2]} · {nombresCapa.get(entrada[3]) ?? entrada[3]}
                </small>
              </li>
            ))
          ) : (
            <li className="buscador-vacio">Sin resultados. Prueba con otro nombre.</li>
          )}
        </ul>
      ) : null}
    </div>
  );
}
