"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Mapa3D from "@/components/Mapa3D";
import PanelCortes from "@/components/PanelCortes";
import {
  cargarCiudades,
  cargarCorte,
  cargarHillshade,
  cargarMeta,
  cargarTerreno,
} from "@/lib/datos";
import { EXAGERACION_DEFECTO, limitarExageracion } from "@/lib/mercator";
import { FACTOR_RELIEVE_DEFECTO, limitarFactorRelieve } from "@/lib/terreno";
import type {
  CiudadResumen,
  FeatureCollection,
  HillshadeMeta,
  Meta,
  TerrenoDem,
} from "@/lib/tipos";

function invalidar(ref: { current: number }): void {
  ref.current += 1;
}

export default function Home() {
  const [ciudades, setCiudades] = useState<CiudadResumen[]>([]);
  const [ciudadSeleccionada, setCiudadSeleccionada] = useState("");
  const [meta, setMeta] = useState<Meta | null>(null);
  const [relieve, setRelieve] = useState<HillshadeMeta | null>(null);
  const [terreno, setTerreno] = useState<TerrenoDem | null>(null);
  const [idx, setIdx] = useState(0);
  const [indiceSlider, setIndiceSlider] = useState(0);
  const [datos, setDatos] = useState<FeatureCollection | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [errorMapa, setErrorMapa] = useState<string | null>(null);
  const [errorRelieve, setErrorRelieve] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [reproduciendo, setReproduciendo] = useState(false);
  const [vista3D, setVista3D] = useState(false);
  const [exageracion, setExageracion] = useState(EXAGERACION_DEFECTO);
  const [factorRelieve, setFactorRelieve] = useState(FACTOR_RELIEVE_DEFECTO);
  const [mostrarMapaBase, setMostrarMapaBase] = useState(false);
  const [capasVisibles, setCapasVisibles] = useState<Set<string>>(() => new Set());
  const [resetKey, setResetKey] = useState(0);
  const [seleccion, setSeleccion] = useState<string | null>(null);

  const cacheRef = useRef(new Map<string, FeatureCollection>());
  const tokenRef = useRef(0);
  const ciudadTokenRef = useRef(0);
  const corteActualRef = useRef(0);
  const ciudadActualRef = useRef("");

  const cargarCiudad = useCallback(async (id: string): Promise<boolean> => {
    const token = ++ciudadTokenRef.current;
    tokenRef.current++;
    setCargando(true);
    setReproduciendo(false);
    setError(null);
    setAviso(null);
    setErrorRelieve(null);
    setSeleccion(null);
    try {
      const [m, h, t] = await Promise.all([
        cargarMeta(id),
        cargarHillshade(id),
        cargarTerreno(id),
      ]);
      if (token !== ciudadTokenRef.current) return false;
      const primero = m.cortes[0];
      const fc = await cargarCorte(id, primero.corte);
      if (token !== ciudadTokenRef.current) return false;
      cacheRef.current = new Map([[primero.corte, fc]]);
      ciudadActualRef.current = id;
      setCiudadSeleccionada(id);
      setMeta(m);
      setRelieve(h);
      setTerreno(t);
      setCapasVisibles(
        new Set(primero.capas.filter((c) => c.activo).map((c) => c.layer)),
      );
      setDatos(fc);
      setIdx(0);
      setIndiceSlider(0);
      corteActualRef.current = 0;
      setCargando(false);
      const vecino = m.cortes[1];
      if (vecino) {
        cargarCorte(id, vecino.corte)
          .then((datosVecino) => {
            if (
              ciudadActualRef.current === id &&
              Math.abs(1 - corteActualRef.current) <= 1
            ) {
              cacheRef.current.set(vecino.corte, datosVecino);
            }
          })
          .catch(() => undefined);
      }
      return true;
    } catch (err) {
      if (token !== ciudadTokenRef.current) return false;
      setCiudadSeleccionada(ciudadActualRef.current);
      setError(
        `No se pudieron cargar los datos de la ciudad: ${err instanceof Error ? err.message : String(err)}`,
      );
      setCargando(false);
      return false;
    }
  }, []);

  useEffect(() => {
    let cancelado = false;
    async function iniciar() {
      try {
        const lista = await cargarCiudades();
        if (cancelado) return;
        setCiudades(lista);
        await cargarCiudad(lista[0].id);
      } catch (err) {
        if (cancelado) return;
        setError(
          `No se pudieron cargar las ciudades: ${err instanceof Error ? err.message : String(err)}`,
        );
        setCargando(false);
      }
    }
    void iniciar();
    return () => {
      cancelado = true;
      invalidar(ciudadTokenRef);
      invalidar(tokenRef);
    };
  }, [cargarCiudad]);

  const podarCache = useCallback((indice: number, metaUsada: Meta) => {
    const permitidos = new Set<string>();
    for (const j of [indice - 1, indice, indice + 1]) {
      const c = metaUsada.cortes[j];
      if (c) permitidos.add(c.corte);
    }
    for (const clave of Array.from(cacheRef.current.keys())) {
      if (!permitidos.has(clave)) cacheRef.current.delete(clave);
    }
  }, []);

  const irACorte = useCallback(async (indice: number, metaUsada: Meta): Promise<boolean> => {
    const objetivo = metaUsada.cortes[indice];
    if (!objetivo) return false;
    const localidad = metaUsada.localidad;
    const token = ++tokenRef.current;
    setIndiceSlider(indice);
    setCargando(true);
    try {
      let fc = cacheRef.current.get(objetivo.corte);
      if (!fc) {
        fc = await cargarCorte(localidad, objetivo.corte);
        if (token !== tokenRef.current) return false;
        cacheRef.current.set(objetivo.corte, fc);
      }
      if (ciudadActualRef.current !== localidad) return false;
      setDatos(fc);
      setIdx(indice);
      corteActualRef.current = indice;
      podarCache(indice, metaUsada);
      setError(null);
      setAviso(null);
      setSeleccion(null);
      setCargando(false);

      for (const vecino of [indice + 1, indice - 1]) {
        const c = metaUsada.cortes[vecino];
        if (c && !cacheRef.current.has(c.corte)) {
          cargarCorte(localidad, c.corte)
            .then((datosVecino) => {
              if (
                ciudadActualRef.current === localidad &&
                Math.abs(vecino - corteActualRef.current) <= 1
              ) {
                cacheRef.current.set(c.corte, datosVecino);
              }
            })
            .catch(() => undefined);
        }
      }
      return true;
    } catch (err) {
      if (token !== tokenRef.current) return false;
      setError(`No se pudo cargar el corte ${objetivo.anio}: ${err instanceof Error ? err.message : String(err)}`);
      setIndiceSlider(corteActualRef.current);
      setReproduciendo(false);
      setCargando(false);
      return false;
    }
  }, [podarCache]);

  useEffect(() => {
    if (!reproduciendo || !meta || cargando) return;
    if (idx >= meta.cortes.length - 1) {
      const id = window.setTimeout(() => setReproduciendo(false), 0);
      return () => window.clearTimeout(id);
    }
    const id = window.setTimeout(() => {
      void irACorte(idx + 1, meta);
    }, 1200);
    return () => window.clearTimeout(id);
  }, [reproduciendo, cargando, idx, meta, irACorte]);

  if (!meta) {
    return (
      <main className="pantalla-carga">
        <p>{error ?? "Cargando mapa…"}</p>
      </main>
    );
  }

  const corteMeta = meta.cortes[idx];
  const mensajeEstado = error ?? errorMapa ?? errorRelieve ?? aviso;

  return (
    <div id="app">
      <PanelCortes
        ciudades={ciudades}
        ciudadSeleccionada={ciudadSeleccionada}
        onCambiarCiudad={(id) => {
          if (id === ciudadSeleccionada) return;
          setCiudadSeleccionada(id);
          void cargarCiudad(id);
        }}
        meta={meta}
        corteMeta={corteMeta}
        idx={idx}
        indiceSlider={indiceSlider}
        cargando={cargando}
        reproduciendo={reproduciendo}
        vista3D={vista3D}
        exageracion={exageracion}
        factorRelieve={factorRelieve}
        hayRelieve={!!relieve && !!terreno}
        mostrarMapaBase={mostrarMapaBase}
        capasVisibles={capasVisibles}
        onAlternarCapa={(layer) => {
          setCapasVisibles((prev) => {
            const siguiente = new Set(prev);
            if (siguiente.has(layer)) siguiente.delete(layer);
            else siguiente.add(layer);
            return siguiente;
          });
        }}
        onCambiarCorte={(nuevo) => {
          if (!meta) return;
          void irACorte(nuevo, meta);
        }}
        onPlay={() => {
          if (reproduciendo) {
            setReproduciendo(false);
            return;
          }
          if (idx >= meta.cortes.length - 1) {
            void irACorte(0, meta).then((ok) => {
              if (ok) setReproduciendo(true);
            });
          } else {
            setReproduciendo(true);
          }
        }}
        onCambiarVista3D={() => setVista3D((v) => !v)}
        onCambiarExageracion={(valor) => setExageracion(limitarExageracion(valor))}
        onCambiarFactorRelieve={(valor) => {
          const factor = limitarFactorRelieve(valor);
          setFactorRelieve(factor);
          if (factor === 0) setErrorRelieve(null);
        }}
        onReencuadrar={() => setResetKey((v) => v + 1)}
        onCambiarFondo={(mapaBase) => {
          setMostrarMapaBase(mapaBase);
          setAviso(null);
          if (mapaBase) setErrorRelieve(null);
        }}
      />
      <main id="mapa-wrap">
        <Mapa3D
          key={meta.localidad}
          meta={meta}
          relieve={relieve}
          terreno={terreno}
          datos={datos}
          capasCorte={corteMeta.capas}
          capasVisibles={capasVisibles}
          anio={corteMeta.anio}
          mostrarMapaBase={mostrarMapaBase}
          vista3D={vista3D}
          exageracion={exageracion}
          factorRelieve={factorRelieve}
          resetKey={resetKey}
          onFalloMapaBase={() => {
            setMostrarMapaBase(false);
            setAviso("No se pudo cargar el mapa base; se muestra el relieve local.");
          }}
          onFalloWebGL={(mensaje) => setErrorMapa(mensaje)}
          onFalloRelieve={() => setErrorRelieve("No se pudo cargar la imagen de relieve.")}
          onCargarRelieve={() => setErrorRelieve(null)}
          onSeleccion={setSeleccion}
        />
        {seleccion ? (
          <div id="seleccion" className="seleccion" role="status">
            {seleccion}
          </div>
        ) : null}
        <div id="estado" className={`estado${mensajeEstado ? " visible" : ""}${error || errorMapa || errorRelieve ? " error" : ""}`} role="status" aria-live="polite">
          {mensajeEstado}
        </div>
      </main>
    </div>
  );
}
