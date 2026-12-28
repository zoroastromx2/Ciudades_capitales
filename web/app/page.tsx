"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import BarraMapa from "@/components/BarraMapa";
import FichaEdificio from "@/components/FichaEdificio";
import Mapa3D, { type EnfoqueMapa, type TourDestino } from "@/components/Mapa3D";
import PanelCapas from "@/components/PanelCapas";
import PanelCortes from "@/components/PanelCortes";
import VistaDividida from "@/components/VistaDividida";
import type { EntradaBusqueda } from "@/lib/busqueda";
import type { CamaraEstado } from "@/lib/camara";
import {
  cargarBusqueda,
  cargarCiudades,
  cargarCorte,
  cargarHillshade,
  cargarMeta,
  cargarTerreno,
} from "@/lib/datos";
import type { InfoEdificio } from "@/lib/edificios";
import { EXAGERACION_DEFECTO, limitarExageracion } from "@/lib/mercator";
import { construirParadasTour } from "@/lib/recorrido";
import {
  aplicarTemaDocumento,
  cambiarTema,
  leerTemaDocumento,
  suscribirTema,
  type Tema,
} from "@/lib/tema";
import { FACTOR_RELIEVE_DEFECTO, limitarFactorRelieve } from "@/lib/terreno";
import {
  ciudadDesdeUrl,
  estadoDesdeUrl,
  urlConCiudad,
  urlConEstado,
} from "@/lib/urlCiudad";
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
  const [busqueda, setBusqueda] = useState<EntradaBusqueda[]>([]);
  const [enfoque, setEnfoque] = useState<EnfoqueMapa | null>(null);
  const [edificioSeleccionado, setEdificioSeleccionado] = useState<InfoEdificio | null>(null);
  const [intentoInicio, setIntentoInicio] = useState(0);
  const [compararAbierto, setCompararAbierto] = useState(false);
  const [fantasmaActivo, setFantasmaActivo] = useState(false);
  const [vistaDividida, setVistaDividida] = useState(false);
  const [idxComparacion, setIdxComparacion] = useState(0);
  const idxComparacionRef = useRef(0);
  const cambiarIdxComparacion = useCallback((nuevo: number) => {
    idxComparacionRef.current = nuevo;
    setIdxComparacion(nuevo);
  }, []);
  const [comparacionCargada, setComparacionCargada] = useState<{
    clave: string;
    fc: FeatureCollection;
  } | null>(null);
  const [tourActivo, setTourActivo] = useState(false);
  const [idxParada, setIdxParada] = useState(0);
  const [tourDestino, setTourDestino] = useState<TourDestino | null>(null);
  const [camaraSync, setCamaraSync] = useState<CamaraEstado | null>(null);
  const [camaraExterna, setCamaraExterna] = useState<CamaraEstado | null>(null);
  const [exportarNonce, setExportarNonce] = useState(0);
  const [exportando, setExportando] = useState(false);
  const tourSeqRef = useRef(0);
  const avisoTimerRef = useRef<number | null>(null);
  const aplicoUrlInicialRef = useRef(false);
  const tema = useSyncExternalStore<Tema>(
    suscribirTema,
    leerTemaDocumento,
    () => "claro",
  );

  useEffect(() => {
    aplicarTemaDocumento(tema);
  }, [tema]);

  const alternarTema = useCallback(() => {
    cambiarTema(tema === "oscuro" ? "claro" : "oscuro");
  }, [tema]);

  const cacheRef = useRef(new Map<string, FeatureCollection>());
  const enfoqueSeqRef = useRef(0);
  const enVueloRef = useRef(new Map<string, Promise<FeatureCollection>>());
  const abortoCiudadRef = useRef<AbortController | null>(null);
  const abortoCorteRef = useRef<AbortController | null>(null);
  const tokenRef = useRef(0);
  const ciudadTokenRef = useRef(0);
  const corteActualRef = useRef(0);
  const ciudadActualRef = useRef("");

  const precargarCorte = useCallback((localidad: string, corte: string) => {
    const clave = `${localidad}:${corte}`;
    const existente = enVueloRef.current.get(clave);
    if (existente) return existente;
    const promesa = cargarCorte(localidad, corte).finally(() => {
      enVueloRef.current.delete(clave);
    });
    enVueloRef.current.set(clave, promesa);
    return promesa;
  }, []);

  const cargarCiudad = useCallback(async (id: string): Promise<boolean> => {
    abortoCiudadRef.current?.abort();
    abortoCorteRef.current?.abort();
    const controller = new AbortController();
    abortoCiudadRef.current = controller;
    const token = ++ciudadTokenRef.current;
    tokenRef.current++;
    setCargando(true);
    setReproduciendo(false);
    setError(null);
    setAviso(null);
    setErrorRelieve(null);
    setSeleccion(null);
    setEdificioSeleccionado(null);
    setEnfoque(null);
    try {
      const [m, h, t, b] = await Promise.all([
        cargarMeta(id, controller.signal),
        cargarHillshade(id, controller.signal).catch((err: unknown) => {
          if (controller.signal.aborted) throw err;
          setErrorRelieve("No se pudo cargar el relieve local.");
          return null;
        }),
        cargarTerreno(id, controller.signal).catch((err: unknown) => {
          if (controller.signal.aborted) throw err;
          setErrorRelieve("No se pudo cargar el relieve local.");
          return null;
        }),
        cargarBusqueda(id, controller.signal),
      ]);
      if (token !== ciudadTokenRef.current) return false;
      const estadoUrl = !aplicoUrlInicialRef.current
        ? estadoDesdeUrl(window.location.search)
        : null;
      const idxInicial =
        estadoUrl?.anio
          ? Math.max(0, m.cortes.findIndex((c) => c.anio === estadoUrl.anio))
          : 0;
      const corteInicial = m.cortes[idxInicial] ?? m.cortes[0];
      const fc = await cargarCorte(id, corteInicial.corte, controller.signal);
      if (token !== ciudadTokenRef.current) return false;
      cacheRef.current = new Map([[corteInicial.corte, fc]]);
      ciudadActualRef.current = id;
      setCiudadSeleccionada(id);
      setMeta(m);
      setRelieve(h);
      setTerreno(t);
      setBusqueda(b);
      if (estadoUrl?.vista3D !== null && estadoUrl?.vista3D !== undefined) {
        setVista3D(estadoUrl.vista3D);
      }
      if (estadoUrl?.capas !== null && estadoUrl?.capas !== undefined) {
        const validas = new Set(corteInicial.capas.map((c) => c.layer));
        const filtradas = estadoUrl.capas.filter((c) => validas.has(c));
        setCapasVisibles(new Set(filtradas));
      } else {
        setCapasVisibles(
          new Set(corteInicial.capas.filter((c) => c.activo).map((c) => c.layer)),
        );
      }
      setDatos(fc);
      setIdx(idxInicial);
      setIndiceSlider(idxInicial);
      cambiarIdxComparacion(
        m.cortes.length > 1 ? (idxInicial > 0 ? idxInicial - 1 : 1) : 0,
      );
      setComparacionCargada(null);
      setFantasmaActivo(false);
      setVistaDividida(false);
      setCamaraSync(null);
      setCamaraExterna(null);
      setCompararAbierto(false);
      setTourActivo(false);
      setIdxParada(0);
      setTourDestino(null);
      setExportando(false);
      setExportarNonce(0);
      corteActualRef.current = idxInicial;
      setCargando(false);
      aplicoUrlInicialRef.current = true;
      const vecino = m.cortes[idxInicial + 1] ?? m.cortes[idxInicial - 1];
      if (vecino) {
        precargarCorte(id, vecino.corte)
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
    } finally {
      if (abortoCiudadRef.current === controller) abortoCiudadRef.current = null;
    }
  }, [precargarCorte, cambiarIdxComparacion]);

  useEffect(() => {
    let cancelado = false;
    async function iniciar() {
      setError(null);
      setCargando(true);
      try {
        const lista = await cargarCiudades();
        if (cancelado) return;
        setCiudades(lista);
        const inicial = ciudadDesdeUrl(lista, window.location.search) ?? lista[0];
        await cargarCiudad(inicial.id);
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
      abortoCiudadRef.current?.abort();
      abortoCorteRef.current?.abort();
      invalidar(ciudadTokenRef);
      invalidar(tokenRef);
    };
  }, [cargarCiudad, intentoInicio]);

  useEffect(() => {
    if (!ciudades.length || !ciudadSeleccionada) return;
    const ciudad = ciudades.find((c) => c.id === ciudadSeleccionada);
    if (!ciudad) return;
    const corteActual = meta?.cortes[idx];
    const destino = meta
      ? urlConEstado(window.location.href, {
          ciudad,
          anio: corteActual?.anio,
          vista3D,
          capas: Array.from(capasVisibles),
        })
      : urlConCiudad(window.location.href, ciudad);
    if (destino !== window.location.href) {
      window.history.replaceState(null, "", destino);
    }
  }, [ciudades, ciudadSeleccionada, meta, idx, vista3D, capasVisibles]);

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
    // idxComparacionRef permite limpiar la comparación sin recrear este callback.
    // (El estado visual se actualiza en el bloque de éxito).
    const objetivo = metaUsada.cortes[indice];
    if (!objetivo) return false;
    const localidad = metaUsada.localidad;
    abortoCorteRef.current?.abort();
    const controller = new AbortController();
    abortoCorteRef.current = controller;
    const token = ++tokenRef.current;
    setIndiceSlider(indice);
    setCargando(true);
    setEdificioSeleccionado(null);
    setEnfoque(null);
    try {
      let fc = cacheRef.current.get(objetivo.corte);
      if (!fc) {
        const clave = `${localidad}:${objetivo.corte}`;
        const enVuelo = enVueloRef.current.get(clave);
        fc = enVuelo
          ? await enVuelo
          : await cargarCorte(localidad, objetivo.corte, controller.signal);
        if (token !== tokenRef.current) return false;
        cacheRef.current.set(objetivo.corte, fc);
      }
      if (ciudadActualRef.current !== localidad) return false;
      setDatos(fc);
      setIdx(indice);
      if (indice === idxComparacionRef.current) {
        setFantasmaActivo(false);
        setVistaDividida(false);
        setCamaraSync(null);
        setCamaraExterna(null);
      }
      corteActualRef.current = indice;
      podarCache(indice, metaUsada);
      setError(null);
      setAviso(null);
      setSeleccion(null);
      setCargando(false);

      for (const vecino of [indice + 1, indice - 1]) {
        const c = metaUsada.cortes[vecino];
        if (c && !cacheRef.current.has(c.corte)) {
          precargarCorte(localidad, c.corte)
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
    } finally {
      if (abortoCorteRef.current === controller) abortoCorteRef.current = null;
    }
  }, [podarCache, precargarCorte]);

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

  useEffect(() => {
    if (!meta) return;
    const corte = meta.cortes[idx];
    document.title = corte
      ? `${corte.titulo || meta.ciudad} · ${meta.ciudad} · SIHCA`
      : `SIHCA · ${meta.ciudad}`;
  }, [meta, idx]);

  const seleccionarBusqueda = useCallback(
    async (entrada: EntradaBusqueda) => {
      if (!meta) return;
      const destino = meta.cortes.findIndex((c) => c.corte === entrada[1]);
      if (destino < 0) return;
      setReproduciendo(false);
      if (destino !== corteActualRef.current) {
        const ok = await irACorte(destino, meta);
        if (!ok) return;
      }
      if (ciudadActualRef.current !== meta.localidad) return;
      setCapasVisibles((prev) => {
        if (prev.has(entrada[3])) return prev;
        const siguiente = new Set(prev);
        siguiente.add(entrada[3]);
        return siguiente;
      });
      setSeleccion(null);
      setEdificioSeleccionado(null);
      enfoqueSeqRef.current += 1;
      setEnfoque({ lon: entrada[4], lat: entrada[5], nonce: enfoqueSeqRef.current });
    },
    [irACorte, meta],
  );

  const cerrarFicha = useCallback(() => setEdificioSeleccionado(null), []);

  const alternarCapa = useCallback((layer: string) => {
    setCapasVisibles((prev) => {
      const siguiente = new Set(prev);
      if (siguiente.has(layer)) siguiente.delete(layer);
      else siguiente.add(layer);
      return siguiente;
    });
  }, []);

  const mostrarAvisoTemporal = useCallback((texto: string) => {
    setAviso(texto);
    if (avisoTimerRef.current !== null) window.clearTimeout(avisoTimerRef.current);
    avisoTimerRef.current = window.setTimeout(() => {
      setAviso(null);
      avisoTimerRef.current = null;
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (avisoTimerRef.current !== null) window.clearTimeout(avisoTimerRef.current);
    };
  }, []);

  // Load comparison reference cut when ghost overlay or split view is active.
  const claveComparacion =
    meta && meta.cortes[idxComparacion]
      ? `${meta.localidad}:${meta.cortes[idxComparacion].corte}`
      : null;

  useEffect(() => {
    if (!meta || !claveComparacion || (!fantasmaActivo && !vistaDividida)) return;
    const refCorte = meta.cortes[idxComparacion];
    if (!refCorte) return;
    const enCache = cacheRef.current.get(refCorte.corte);
    const controller = new AbortController();
    let cancelado = false;
    const promesa = enCache
      ? Promise.resolve(enCache)
      : cargarCorte(meta.localidad, refCorte.corte, controller.signal);
    promesa
      .then((fc) => {
        if (!cancelado) setComparacionCargada({ clave: claveComparacion, fc });
      })
      .catch(() => {
        if (!cancelado && !controller.signal.aborted) {
          setAviso("No se pudo cargar el corte de comparación.");
        }
      });
    return () => {
      cancelado = true;
      controller.abort();
    };
  }, [meta, claveComparacion, fantasmaActivo, vistaDividida, idxComparacion]);

  const datosComparacion =
    (fantasmaActivo || vistaDividida) &&
    claveComparacion &&
    comparacionCargada?.clave === claveComparacion
      ? comparacionCargada.fc
      : null;

  const paradasTour = useMemo(() => {
    if (!meta) return [];
    const corte = meta.cortes[idx];
    if (!corte) return [];
    return construirParadasTour(meta, corte, busqueda);
  }, [meta, idx, busqueda]);

  const irAParada = useCallback(
    (indice: number) => {
      if (!paradasTour.length) return;
      const normalizado = ((indice % paradasTour.length) + paradasTour.length) % paradasTour.length;
      setIdxParada(normalizado);
      tourSeqRef.current += 1;
      setTourDestino({ parada: paradasTour[normalizado], nonce: tourSeqRef.current });
    },
    [paradasTour],
  );

  const toggleTour = useCallback(() => {
    if (tourActivo) {
      setTourActivo(false);
      return;
    }
    if (!paradasTour.length) return;
    setReproduciendo(false);
    setVistaDividida(false);
    setVista3D(true);
    setIdxParada(0);
    setTourActivo(true);
    tourSeqRef.current += 1;
    setTourDestino({ parada: paradasTour[0], nonce: tourSeqRef.current });
  }, [tourActivo, paradasTour]);

  useEffect(() => {
    if (!tourActivo || !paradasTour.length) return;
    const actual = paradasTour[idxParada] ?? paradasTour[0];
    const id = window.setTimeout(() => {
      const siguiente = (idxParada + 1) % paradasTour.length;
      setIdxParada(siguiente);
      tourSeqRef.current += 1;
      setTourDestino({ parada: paradasTour[siguiente], nonce: tourSeqRef.current });
    }, actual.duracionMs + actual.pausaMs);
    return () => window.clearTimeout(id);
  }, [tourActivo, idxParada, paradasTour]);

  const cancelarTour = useCallback(() => {
    setTourActivo(false);
  }, []);

  const iniciarExportarPng = useCallback(() => {
    if (exportando || vistaDividida) return;
    setError(null);
    setExportando(true);
    setExportarNonce((n) => n + 1);
  }, [exportando, vistaDividida]);

  // Global keyboard shortcuts (ignored inside editable form controls).
  useEffect(() => {
    if (!meta) return;
    const alPresionar = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (e.defaultPrevented) return;
      if (document.querySelector("dialog[open]")) return;
      const control = e.target instanceof Element ? e.target : null;
      if (
        control?.closest(
          "input, select, textarea, button, a, summary, [contenteditable], [role='button'], [role='separator'], [role='slider'], [role='dialog']",
        )
      ) {
        return;
      }
      if (target?.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (corteActualRef.current > 0) void irACorte(corteActualRef.current - 1, meta);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (corteActualRef.current < meta.cortes.length - 1) {
          void irACorte(corteActualRef.current + 1, meta);
        }
      } else if (e.key === " ") {
        e.preventDefault();
        if (reproduciendo) {
          setReproduciendo(false);
        } else if (corteActualRef.current >= meta.cortes.length - 1) {
          void irACorte(0, meta).then((ok) => {
            if (ok) setReproduciendo(true);
          });
        } else {
          setReproduciendo(true);
        }
      } else if (e.key === "3") {
        e.preventDefault();
        setVista3D((v) => !v);
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        setResetKey((v) => v + 1);
      } else if (e.key === "c" || e.key === "C") {
        e.preventDefault();
        if (meta.cortes.length > 1) setCompararAbierto((v) => !v);
      } else if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        toggleTour();
      } else if (e.key === "Escape") {
        if (tourActivo) setTourActivo(false);
        else if (vistaDividida) setVistaDividida(false);
        else if (compararAbierto) setCompararAbierto(false);
      }
    };
    window.addEventListener("keydown", alPresionar);
    return () => window.removeEventListener("keydown", alPresionar);
  }, [meta, irACorte, reproduciendo, toggleTour, tourActivo, vistaDividida, compararAbierto]);

  if (!meta) {
    return (
      <main className="pantalla-carga">
        <p>{error ?? "Cargando mapa…"}</p>
        {error ? (
          <button
            type="button"
            onClick={() => {
              setError(null);
              setCargando(true);
              setIntentoInicio((valor) => valor + 1);
            }}
          >
            Reintentar
          </button>
        ) : null}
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
        tema={tema}
        onAlternarTema={alternarTema}
        busqueda={busqueda}
        onSeleccionarBusqueda={seleccionarBusqueda}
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
          datosFantasma={fantasmaActivo && idxComparacion !== idx ? datosComparacion : null}
          capasCorte={corteMeta.capas}
          capasVisibles={capasVisibles}
          anio={corteMeta.anio}
          tituloCorte={corteMeta.titulo || meta.ciudad}
          mostrarMapaBase={mostrarMapaBase}
          tema={tema}
          vista3D={vista3D}
          exageracion={exageracion}
          factorRelieve={factorRelieve}
          resetKey={resetKey}
          enfoque={enfoque}
          tourDestino={tourDestino}
          animarTransicion={true}
          camaraExterna={vistaDividida ? camaraExterna : null}
          exportarNonce={exportarNonce}
          edificioSeleccionado={edificioSeleccionado?.indice ?? null}
          onFalloMapaBase={() => {
            setMostrarMapaBase(false);
            setAviso("No se pudo cargar el mapa base; se muestra el relieve local.");
          }}
          onFalloWebGL={(mensaje) => setErrorMapa(mensaje)}
          onFalloRelieve={() => setErrorRelieve("No se pudo cargar la imagen de relieve.")}
          onCargarRelieve={() => setErrorRelieve(null)}
          onSeleccion={setSeleccion}
          onSeleccionarEdificio={setEdificioSeleccionado}
          onCambiarCamara={vistaDividida ? setCamaraSync : undefined}
          onCancelarTour={tourActivo ? cancelarTour : undefined}
          onExportarFin={(archivo, err) => {
            setExportando(false);
            setError(null);
            if (err) setError(`No se pudo exportar PNG: ${err}`);
            else if (archivo) mostrarAvisoTemporal(`Imagen guardada: ${archivo}`);
          }}
        />
        {vistaDividida && meta.cortes[idxComparacion] ? (
          <VistaDividida
            meta={meta}
            relieve={relieve}
            terreno={terreno}
            corteRef={meta.cortes[idxComparacion]}
            datosRefCorte={datosComparacion}
            anioActual={corteMeta.anio}
            capasVisibles={capasVisibles}
            mostrarMapaBase={mostrarMapaBase}
            tema={tema}
            exageracion={exageracion}
            factorRelieve={factorRelieve}
            camara={camaraSync}
            onCambiarCamara={setCamaraExterna}
            onCerrar={() => {
              setVistaDividida(false);
              setCamaraSync(null);
              setCamaraExterna(null);
            }}
            onFalloMapa={(mensaje) => {
              setVistaDividida(false);
              setCamaraSync(null);
              setCamaraExterna(null);
              setAviso(mensaje);
            }}
            onFalloMapaBase={() => {
              setMostrarMapaBase(false);
              setAviso("No se pudo cargar el mapa base; se muestra el relieve local.");
            }}
          />
        ) : null}
        <BarraMapa
          cortes={meta.cortes}
          idxActual={idx}
          compararAbierto={compararAbierto}
          onToggleComparar={() => setCompararAbierto((v) => !v)}
          fantasmaActivo={fantasmaActivo}
          onToggleFantasma={() => {
            if (idxComparacion === idx) return;
            setFantasmaActivo((v) => !v);
          }}
          idxComparacion={idxComparacion}
          onCambiarIdxComparacion={(nuevo) => {
            cambiarIdxComparacion(nuevo);
            if (nuevo === idx) {
              setFantasmaActivo(false);
              setVistaDividida(false);
              setCamaraSync(null);
              setCamaraExterna(null);
            }
          }}
          vistaDividida={vistaDividida}
          onToggleVistaDividida={() => {
            if (idxComparacion === idx) return;
            setTourActivo(false);
            if (vistaDividida) {
              setVistaDividida(false);
              setCamaraSync(null);
              setCamaraExterna(null);
            } else {
              setVistaDividida(true);
            }
          }}
          tourActivo={tourActivo}
          paradaActual={paradasTour[idxParada] ?? null}
          idxParada={idxParada}
          totalParadas={paradasTour.length}
          onToggleTour={toggleTour}
          onPrevParada={() => irAParada(idxParada - 1)}
          onNextParada={() => irAParada(idxParada + 1)}
          onExportarPng={iniciarExportarPng}
          exportando={exportando}
        />
        <PanelCapas
          capas={corteMeta.capas}
          stats={corteMeta.stats}
          capasVisibles={capasVisibles}
          onAlternarCapa={alternarCapa}
          onAbrir={cerrarFicha}
        />
        {edificioSeleccionado ? (
          <FichaEdificio
            info={edificioSeleccionado}
            ciudad={meta.ciudad}
            anio={corteMeta.anio}
            exageracion={exageracion}
            onCerrar={cerrarFicha}
          />
        ) : null}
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
