"use client";

import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import { CapaManzanas3D } from "@/lib/capa3d";
import { aplicarCamara, crearEmisorCamara, leerCamara, type CamaraEstado } from "@/lib/camara";
import { construirCapasVectoriales } from "@/lib/capasVectoriales";
import { rutaPublica } from "@/lib/datos";
import { construirEdificiosSimulados } from "@/lib/edificios";
import type { Tema } from "@/lib/tema";
import { construirTerreno, muestrearElevacion } from "@/lib/terreno";
import type {
  CorteMeta,
  FeatureCollection,
  HillshadeMeta,
  Meta,
  TerrenoDem,
} from "@/lib/tipos";

interface Props {
  meta: Meta;
  relieve: HillshadeMeta | null;
  terreno: TerrenoDem | null;
  corteRef: CorteMeta;
  datosRefCorte: FeatureCollection | null;
  anioActual: string;
  capasVisibles: ReadonlySet<string>;
  mostrarMapaBase: boolean;
  tema: Tema;
  exageracion: number;
  factorRelieve: number;
  camara: CamaraEstado | null;
  onCambiarCamara: (cam: CamaraEstado) => void;
  onCerrar: () => void;
  onFalloMapa?: (mensaje: string) => void;
  onFalloMapaBase?: () => void;
}

export default function VistaDividida({
  meta,
  relieve,
  terreno,
  corteRef,
  datosRefCorte,
  anioActual,
  capasVisibles,
  mostrarMapaBase,
  tema,
  exageracion,
  factorRelieve,
  camara,
  onCambiarCamara,
  onCerrar,
  onFalloMapa,
  onFalloMapaBase,
}: Props) {
  const [posicion, setPosicion] = useState(50);
  const [listo, setListo] = useState(0);
  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const mapaDivRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const capaRef = useRef<CapaManzanas3D | null>(null);
  const arrastrandoRef = useRef(false);
  const bloqueandoSyncRef = useRef(false);
  const erroresBaseRef = useRef(0);
  const baseCargadaRef = useRef(false);
  const mostrarBaseRef = useRef(mostrarMapaBase);
  const onCambiarCamaraRef = useRef(onCambiarCamara);
  const onFalloMapaRef = useRef(onFalloMapa);
  const onFalloMapaBaseRef = useRef(onFalloMapaBase);
  const temaRef = useRef(tema);
  const camaraInicialRef = useRef(camara);

  useEffect(() => {
    onCambiarCamaraRef.current = onCambiarCamara;
  }, [onCambiarCamara]);

  useEffect(() => {
    onFalloMapaRef.current = onFalloMapa;
  }, [onFalloMapa]);

  useEffect(() => {
    onFalloMapaBaseRef.current = onFalloMapaBase;
  }, [onFalloMapaBase]);

  useEffect(() => {
    mostrarBaseRef.current = mostrarMapaBase;
    if (mostrarMapaBase) erroresBaseRef.current = 0;
  }, [mostrarMapaBase]);

  useEffect(() => {
    temaRef.current = tema;
  }, [tema]);

  useEffect(() => {
    if (!mapaDivRef.current) return;
    const boundsML: [[number, number], [number, number]] = [
      [meta.bounds[0][1], meta.bounds[0][0]],
      [meta.bounds[1][1], meta.bounds[1][0]],
    ];
    const centro: [number, number] = camaraInicialRef.current
      ? camaraInicialRef.current.center
      : [(boundsML[0][0] + boundsML[1][0]) / 2, (boundsML[0][1] + boundsML[1][1]) / 2];

    maplibregl.setWorkerUrl(rutaPublica("maplibre-gl-worker.js"));
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: mapaDivRef.current,
        style: {
          version: 8,
          sources: {},
          layers: [
            {
              id: "fondo-ref",
              type: "background",
              paint: {
                "background-color": temaRef.current === "oscuro" ? "#181512" : "#e8e5db",
              },
            },
          ],
        },
        center: centro,
        zoom: camaraInicialRef.current?.zoom ?? 13,
        pitch: camaraInicialRef.current?.pitch ?? 0,
        bearing: camaraInicialRef.current?.bearing ?? 0,
        maxPitch: 75,
        minZoom: 9,
        maxZoom: 19,
        bounds: camaraInicialRef.current ? undefined : boundsML,
        fitBoundsOptions: { padding: 24 },
        attributionControl: false,
      });
    } catch (err) {
      const detalle = err instanceof Error ? err.message : String(err);
      onFalloMapaRef.current?.(
        `No se pudo iniciar la vista dividida: el navegador no pudo crear otro mapa WebGL2 (${detalle}).`,
      );
      return;
    }
    mapRef.current = map;

    map.on("sourcedata", (e) => {
      const ev = e as { sourceId?: string; tile?: unknown };
      if (ev.sourceId !== "osm-ref" || !ev.tile) return;
      baseCargadaRef.current = true;
      erroresBaseRef.current = 0;
    });

    map.on("load", () => {
      map.addSource("osm-ref", {
        type: "raster",
        tiles: [meta.mapaBaseUrl ?? "https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
      });
      map.addLayer({
        id: "mapa-base-ref",
        type: "raster",
        source: "osm-ref",
        layout: { visibility: "none" },
        paint: {
          "raster-saturation": -0.6,
          "raster-contrast": -0.05,
          "raster-brightness-min": 0.05,
          "raster-brightness-max": 1,
          "raster-fade-duration": 0,
        },
      });
      const capa = new CapaManzanas3D({ animarAgua: false });
      capaRef.current = capa;
      capa.setTema(temaRef.current);
      map.addLayer(capa);
      setListo((v) => v + 1);
    });

    map.on("error", (e) => {
      const ev = e as { sourceId?: string; error?: { name?: string } };
      if (ev.sourceId !== "osm-ref" || !mostrarBaseRef.current) return;
      if (baseCargadaRef.current || ev.error?.name === "AbortError") return;
      erroresBaseRef.current += 1;
      if (erroresBaseRef.current >= 3) {
        erroresBaseRef.current = 0;
        onFalloMapaBaseRef.current?.();
      }
    });

    const emisorCamara = crearEmisorCamara(
      () => (bloqueandoSyncRef.current ? null : leerCamara(map)),
      (camaraActual) => onCambiarCamaraRef.current(camaraActual),
    );
    map.on("move", (e) => {
      if (bloqueandoSyncRef.current) return;
      if (!e.originalEvent) return;
      emisorCamara.programar();
    });

    return () => {
      emisorCamara.cancelar();
      capaRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [meta]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !camara || !listo) return;
    bloqueandoSyncRef.current = true;
    try {
      aplicarCamara(map, camara);
    } finally {
      bloqueandoSyncRef.current = false;
    }
  }, [camara, listo]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !listo) return;
    const oscuro = tema === "oscuro";
    if (map.getLayer("fondo-ref")) {
      map.setPaintProperty("fondo-ref", "background-color", oscuro ? "#181512" : "#e8e5db");
    }
    if (map.getLayer("mapa-base-ref")) {
      map.setLayoutProperty("mapa-base-ref", "visibility", mostrarMapaBase ? "visible" : "none");
      map.setPaintProperty("mapa-base-ref", "raster-saturation", oscuro ? -0.78 : -0.6);
      map.setPaintProperty("mapa-base-ref", "raster-brightness-max", oscuro ? 0.56 : 1);
    }
    capaRef.current?.setTema(tema);
  }, [tema, mostrarMapaBase, listo]);

  useEffect(() => {
    const capa = capaRef.current;
    if (!listo || !capa) return;
    if (!terreno) {
      capa.setTerreno(null);
      return;
    }
    const origen: [number, number] = [
      (meta.bounds[0][1] + meta.bounds[1][1]) / 2,
      (meta.bounds[0][0] + meta.bounds[1][0]) / 2,
    ];
    capa.setTerreno(construirTerreno(terreno, origen));
  }, [terreno, listo, meta.bounds]);

  useEffect(() => {
    const capa = capaRef.current;
    if (!listo || !capa) return;
    const activo = !!relieve && !!terreno && !mostrarMapaBase && factorRelieve > 0;
    const variante = activo
      ? relieve?.variantes?.find((v) => v.url && Math.abs(v.factor - factorRelieve) < 1e-6)
      : undefined;
    const url = variante?.url
      ? rutaPublica(`data/${encodeURIComponent(meta.localidad)}/${variante.url}`)
      : null;
    capa.setTexturaTerreno(url);
    capa.setTerrenoVisible(!!terreno && !!url, factorRelieve);
  }, [relieve, terreno, factorRelieve, mostrarMapaBase, listo, meta.localidad]);

  useEffect(() => {
    const capa = capaRef.current;
    if (!listo || !capa) return;
    const id = window.setTimeout(() => {
      if (capaRef.current !== capa) return;
      const origen: [number, number] = [
        (meta.bounds[0][1] + meta.bounds[1][1]) / 2,
        (meta.bounds[0][0] + meta.bounds[1][0]) / 2,
      ];
      const factorBase = relieve && terreno && !mostrarMapaBase ? factorRelieve : 0;
      const elevacionBase =
        factorBase > 0 && terreno
          ? (lon: number, lat: number) =>
              (muestrearElevacion(terreno, lon, lat) - terreno.elevacionBase) * factorBase
          : undefined;
      if (!datosRefCorte || !capasVisibles.has("012")) {
        capa.setDatos(null);
      } else {
        const edificios = construirEdificiosSimulados(
          datosRefCorte.features,
          { origen, exageracion, anio: corteRef.anio, elevacionBase },
          `${meta.localidad}:ref:${corteRef.anio}`,
        );
        capa.setDatos(edificios, false);
      }
      const capasPorLayer = new Map(corteRef.capas.map((c) => [c.layer, c]));
      const vectorial = construirCapasVectoriales(datosRefCorte?.features ?? [], {
        origen,
        capasVisibles,
        capasPorLayer,
        elevacion: elevacionBase ?? (() => 0),
      });
      capa.setCapasVectoriales(vectorial);
    }, 40);
    return () => window.clearTimeout(id);
  }, [
    datosRefCorte,
    corteRef,
    capasVisibles,
    exageracion,
    factorRelieve,
    mostrarMapaBase,
    relieve,
    terreno,
    listo,
    meta.bounds,
    meta.localidad,
  ]);

  const actualizarDesdeClienteX = (clientX: number) => {
    const rect = contenedorRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPosicion(Math.max(10, Math.min(90, pct)));
  };

  const anioRef = Number(corteRef.anio);
  const anioAct = Number(anioActual);
  const etiquetaRef =
    Number.isFinite(anioRef) && Number.isFinite(anioAct)
      ? anioRef < anioAct
        ? "Antes"
        : anioRef > anioAct
          ? "Después"
          : "Referencia"
      : "Referencia";

  return (
    <div ref={contenedorRef} className="vista-dividida" aria-label="Comparación lado a lado">
      <div
        className="vista-dividida-izq"
        style={{ clipPath: `inset(0 ${100 - posicion}% 0 0)` }}
      >
        <div ref={mapaDivRef} className="vista-dividida-mapa" />
      </div>

      <span className="vista-etiqueta izq">{etiquetaRef} · {corteRef.anio}</span>
      <span className="vista-etiqueta der">Actual · {anioActual}</span>

      <button
        type="button"
        className="vista-cerrar"
        aria-label="Cerrar vista dividida"
        onClick={onCerrar}
      >
        Cerrar división
      </button>

      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Ajustar divisor de comparación"
        aria-valuemin={10}
        aria-valuemax={90}
        aria-valuenow={Math.round(posicion)}
        tabIndex={0}
        className="vista-divisor"
        style={{ left: `${posicion}%` }}
        onPointerDown={(e) => {
          arrastrandoRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          actualizarDesdeClienteX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!arrastrandoRef.current) return;
          actualizarDesdeClienteX(e.clientX);
        }}
        onPointerUp={() => {
          arrastrandoRef.current = false;
        }}
        onPointerCancel={() => {
          arrastrandoRef.current = false;
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft") {
            e.preventDefault();
            e.stopPropagation();
            setPosicion((p) => Math.max(10, p - 4));
          } else if (e.key === "ArrowRight") {
            e.preventDefault();
            e.stopPropagation();
            setPosicion((p) => Math.min(90, p + 4));
          }
        }}
      >
        <span className="vista-manija" aria-hidden="true">‹›</span>
      </div>
    </div>
  );
}
