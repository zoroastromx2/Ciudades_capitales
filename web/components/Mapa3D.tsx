"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import { CapaManzanas3D, type InfoCuadroEtiquetas } from "@/lib/capa3d";
import { construirCapasVectoriales, construirHuellaFantasma } from "@/lib/capasVectoriales";
import { rutaPublica } from "@/lib/datos";
import {
  cajaEtiqueta,
  cajaEtiquetaInsignia,
  claseJerarquiaEtiqueta,
  colocarEtiquetas,
  construirEtiquetas,
  normalizarOrientacion,
  OFFSET_INSIGNIA_Y,
  tamanoEtiquetaLegible,
  type EtiquetaDato,
  type JerarquiaEtiqueta,
} from "@/lib/etiquetas";
import {
  construirEdificiosSimulados,
  type DatosEdificios,
  type InfoEdificio,
} from "@/lib/edificios";
import {
  aplicarCamara,
  crearEmisorCamara,
  leerCamara,
  type CamaraEstado,
} from "@/lib/camara";
import { exportarMapaPng } from "@/lib/exportarPng";
import { aMetrosLocales, metrosLocalesALonLat } from "@/lib/mercator";
import type { ParadaTour } from "@/lib/recorrido";
import type { Tema } from "@/lib/tema";
import { construirTerreno, muestrearElevacion } from "@/lib/terreno";
import type {
  CapaMeta,
  FeatureCollection,
  HillshadeMeta,
  Meta,
  TerrenoDem,
} from "@/lib/tipos";

export interface EnfoqueMapa {
  lon: number;
  lat: number;
  nonce: number;
}

export interface TourDestino {
  parada: ParadaTour;
  nonce: number;
}

interface Props {
  meta: Meta;
  relieve: HillshadeMeta | null;
  terreno: TerrenoDem | null;
  datos: FeatureCollection | null;
  datosFantasma?: FeatureCollection | null;
  capasCorte: CapaMeta[];
  capasVisibles: ReadonlySet<string>;
  anio: string;
  tituloCorte?: string;
  mostrarMapaBase: boolean;
  tema: Tema;
  vista3D: boolean;
  exageracion: number;
  factorRelieve: number;
  resetKey: number;
  enfoque: EnfoqueMapa | null;
  tourDestino?: TourDestino | null;
  animarTransicion?: boolean;
  camaraExterna?: CamaraEstado | null;
  exportarNonce?: number;
  edificioSeleccionado: number | null;
  onFalloMapaBase: () => void;
  onFalloWebGL: (mensaje: string) => void;
  onFalloRelieve: () => void;
  onCargarRelieve: () => void;
  onSeleccion: (texto: string | null) => void;
  onSeleccionarEdificio: (info: InfoEdificio | null) => void;
  onCambiarCamara?: (cam: CamaraEstado) => void;
  onCancelarTour?: () => void;
  onExportarFin?: (archivo: string | null, error?: string) => void;
}

interface EtiquetaDom {
  dato: EtiquetaDato;
  jerarquia: JerarquiaEtiqueta;
  el: HTMLSpanElement;
  x: number;
  y: number;
  zActual: number;
  rotacion: number;
  ancho: number;
  alto: number;
  fontPx: number;
  colisionVisible: boolean;
  oculta: boolean;
}

export default function Mapa3D({
  meta,
  relieve,
  terreno,
  datos,
  datosFantasma = null,
  capasCorte,
  capasVisibles,
  anio,
  tituloCorte = "",
  mostrarMapaBase,
  tema,
  vista3D,
  exageracion,
  factorRelieve,
  resetKey,
  enfoque,
  tourDestino = null,
  animarTransicion = false,
  camaraExterna = null,
  exportarNonce = 0,
  edificioSeleccionado,
  onFalloMapaBase,
  onFalloWebGL,
  onFalloRelieve,
  onCargarRelieve,
  onSeleccion,
  onSeleccionarEdificio,
  onCambiarCamara,
  onCancelarTour,
  onExportarFin,
}: Props) {
  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const etiquetasContenedorRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const capaRef = useRef<CapaManzanas3D | null>(null);
  const listoRef = useRef(false);
  const erroresBaseRef = useRef(0);
  const baseCargadaRef = useRef(false);
  const mostrarBaseRef = useRef(mostrarMapaBase);
  const temaRef = useRef(tema);
  const anioRef = useRef(anio);
  const onFalloRef = useRef(onFalloMapaBase);
  const onFalloWebGLRef = useRef(onFalloWebGL);
  const onFalloRelieveRef = useRef(onFalloRelieve);
  const onCargarRelieveRef = useRef(onCargarRelieve);
  const onSeleccionRef = useRef(onSeleccion);
  const onSeleccionarEdificioRef = useRef(onSeleccionarEdificio);
  const onCambiarCamaraRef = useRef(onCambiarCamara);
  const onCancelarTourRef = useRef(onCancelarTour);
  const onExportarFinRef = useRef(onExportarFin);
  const tituloCorteRef = useRef(tituloCorte);
  const bloqueandoSyncRef = useRef(false);
  const datosEdificiosRef = useRef<DatosEdificios | null>(null);
  const ultimoHoverRef = useRef(0);
  const etiquetasRef = useRef<EtiquetaDom[]>([]);
  const colisionPendienteRef = useRef(false);
  const zoomRefEtiquetasRef = useRef(0);
  const ultimoAnioAnimRef = useRef<string | null>(null);
  const exportacionProcesadaRef = useRef(exportarNonce);
  const exageracionRef = useRef(exageracion);
  const [listo, setListo] = useState(0);

  useEffect(() => {
    exageracionRef.current = exageracion;
  }, [exageracion]);

  useEffect(() => {
    mostrarBaseRef.current = mostrarMapaBase;
  }, [mostrarMapaBase]);

  useEffect(() => {
    temaRef.current = tema;
    const map = mapRef.current;
    if (!map || !listo) return;
    const oscuro = tema === "oscuro";
    if (map.getLayer("fondo")) {
      map.setPaintProperty("fondo", "background-color", oscuro ? "#181512" : "#e8e5db");
    }
    if (map.getLayer("mapa-base")) {
      map.setPaintProperty("mapa-base", "raster-saturation", oscuro ? -0.78 : -0.6);
      map.setPaintProperty("mapa-base", "raster-contrast", oscuro ? 0.08 : -0.05);
      map.setPaintProperty("mapa-base", "raster-brightness-min", oscuro ? 0.02 : 0.05);
      map.setPaintProperty("mapa-base", "raster-brightness-max", oscuro ? 0.56 : 1);
    }
    capaRef.current?.setTema(tema);
  }, [tema, listo]);
  useEffect(() => {
    anioRef.current = anio;
  }, [anio]);
  useEffect(() => {
    tituloCorteRef.current = tituloCorte;
  }, [tituloCorte]);
  useEffect(() => {
    onFalloRef.current = onFalloMapaBase;
  }, [onFalloMapaBase]);
  useEffect(() => {
    onFalloWebGLRef.current = onFalloWebGL;
  }, [onFalloWebGL]);
  useEffect(() => {
    onFalloRelieveRef.current = onFalloRelieve;
  }, [onFalloRelieve]);
  useEffect(() => {
    onCargarRelieveRef.current = onCargarRelieve;
  }, [onCargarRelieve]);
  useEffect(() => {
    onSeleccionRef.current = onSeleccion;
  }, [onSeleccion]);
  useEffect(() => {
    onSeleccionarEdificioRef.current = onSeleccionarEdificio;
  }, [onSeleccionarEdificio]);
  useEffect(() => {
    onCambiarCamaraRef.current = onCambiarCamara;
  }, [onCambiarCamara]);
  useEffect(() => {
    onCancelarTourRef.current = onCancelarTour;
  }, [onCancelarTour]);
  useEffect(() => {
    onExportarFinRef.current = onExportarFin;
  }, [onExportarFin]);

  useEffect(() => {
    const map = mapRef.current;
    if (!onCambiarCamara || !map || !listoRef.current) return;
    onCambiarCamara(leerCamara(map));
  }, [onCambiarCamara, listo]);

  const actualizarEtiquetas = useCallback((info: InfoCuadroEtiquetas) => {
    const { matrix, worldSize, ancho, alto, zoom, bearing, origenMercator, escalaMercator } = info;
    if (contenedorRef.current) {
      contenedorRef.current.dataset.bearing = bearing.toFixed(2);
    }
    const lista = etiquetasRef.current;
    if (!lista.length) {
      colisionPendienteRef.current = false;
      return;
    }
    const recolocar = colisionPendienteRef.current;
    const pitchActual = mapRef.current?.getPitch() ?? 0;
    const elevacionInsignia =
      pitchActual > 1
        ? Math.min(1, pitchActual / 55) * 18 * (exageracionRef.current / 0.1)
        : 0;
    for (const item of lista) {
      if (!recolocar && !item.colisionVisible) continue;
      const nx = origenMercator[0] + item.dato.localX * escalaMercator;
      const ny = origenMercator[1] + item.dato.localY * escalaMercator;
      const wx = nx * worldSize;
      const wy = ny * worldSize;
      const wz = item.dato.esInsignia
        ? item.dato.z + elevacionInsignia
        : item.dato.z;
      item.zActual = wz;
      const cx = matrix[0] * wx + matrix[4] * wy + matrix[8] * wz + matrix[12];
      const cy = matrix[1] * wx + matrix[5] * wy + matrix[9] * wz + matrix[13];
      const cw = matrix[3] * wx + matrix[7] * wy + matrix[11] * wz + matrix[15];
      if (!(cw > 1e-9)) {
        item.x = Number.NaN;
        item.y = Number.NaN;
        item.oculta = false;
        item.el.dataset.oculta = "0";
        item.el.style.visibility = "hidden";
        item.el.style.display = "none";
        continue;
      }
      const x = (cx / cw * 0.5 + 0.5) * ancho;
      const y = (0.5 - cy / cw * 0.5) * alto;
      item.x = x;
      item.y = y;
      const angulo = item.dato.giraConMapa
        ? normalizarOrientacion(item.dato.rotacion - bearing)
        : item.dato.rotacion;
      item.rotacion = angulo;
      if (item.dato.esInsignia) {
        item.el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) translate(-50%, -100%) translateY(-${OFFSET_INSIGNIA_Y}px)`;
      } else {
        const rotacion = angulo ? ` rotate(${angulo.toFixed(2)}deg)` : "";
        item.el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)${rotacion} translateY(-100%)`;
      }
      item.el.style.visibility = "visible";
      if (!recolocar) {
        const oculta = item.dato.esInsignia
          ? false
          : (capaRef.current?.estaOcluidaEtiqueta(
              item.dato.localX,
              item.dato.localY,
              item.zActual,
              x,
              y,
              ancho,
              alto,
            ) ?? false);
        item.oculta = oculta;
        item.el.dataset.oculta = oculta ? "1" : "0";
        item.el.style.display = item.colisionVisible && !oculta ? "" : "none";
      }
    }
    if (!recolocar) return;
    colisionPendienteRef.current = false;
    const zoomRef = zoomRefEtiquetasRef.current;
    let hayQueMedir = false;
    for (const item of lista) {
      const px = tamanoEtiquetaLegible(item.dato.altura, zoom, zoomRef, item.jerarquia);
      const medible = px >= 0.5 && Number.isFinite(item.x);
      item.el.style.display = medible ? "" : "none";
      if (!medible) continue;
      if (item.ancho <= 0 || item.alto <= 0 || Math.abs(item.fontPx - px) > 0.05) {
        item.el.style.fontSize = `${px.toFixed(2)}px`;
        item.fontPx = px;
        hayQueMedir = true;
      }
    }
    if (hayQueMedir) {
      for (const item of lista) {
        if (item.el.style.display === "none") continue;
        item.ancho = item.el.offsetWidth;
        item.alto = item.el.offsetHeight;
      }
    }
    const candidatas = lista.map((item) => ({
      prioridad: item.dato.prioridad,
      texto: item.dato.texto,
      caja:
        item.el.style.display !== "none" && item.ancho > 0 && item.alto > 0
          ? item.dato.esInsignia
            ? cajaEtiquetaInsignia(item.x, item.y, item.ancho, item.alto)
            : cajaEtiqueta(item.x, item.y, item.ancho, item.alto, item.rotacion)
          : null,
    }));
    const ocultas = new Array<boolean>(lista.length).fill(false);
    const visibles = colocarEtiquetas(
      candidatas,
      (i) => {
        const item = lista[i];
        const oculta = item.dato.esInsignia
          ? false
          : (capaRef.current?.estaOcluidaEtiqueta(
              item.dato.localX,
              item.dato.localY,
              item.zActual,
              item.x,
              item.y,
              ancho,
              alto,
            ) ?? false);
        ocultas[i] = oculta;
        return oculta;
      },
      140,
    );
    for (let i = 0; i < lista.length; i++) {
      const item = lista[i];
      const visible = !!candidatas[i].caja && visibles[i];
      item.colisionVisible = visible;
      if (visible) {
        item.oculta = false;
        item.el.dataset.oculta = "0";
        item.el.style.display = "";
      } else if (ocultas[i]) {
        item.oculta = true;
        item.el.dataset.oculta = "1";
        item.el.style.display = "none";
      } else {
        item.oculta = false;
        item.el.dataset.oculta = "0";
        item.el.style.display = "none";
      }
    }
  }, []);

  useEffect(() => {
    if (!contenedorRef.current) return;
    const contenedor = contenedorRef.current;
    const boundsML: [[number, number], [number, number]] = [
      [meta.bounds[0][1], meta.bounds[0][0]],
      [meta.bounds[1][1], meta.bounds[1][0]],
    ];
    const centro: [number, number] = [
      (boundsML[0][0] + boundsML[1][0]) / 2,
      (boundsML[0][1] + boundsML[1][1]) / 2,
    ];
    maplibregl.setWorkerUrl(rutaPublica("maplibre-gl-worker.js"));
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: contenedor,
        style: {
          version: 8,
          sources: {},
          layers: [
            {
              id: "fondo",
              type: "background",
              paint: {
                "background-color": temaRef.current === "oscuro" ? "#181512" : "#e8e5db",
              },
            },
          ],
        },
        center: centro,
        zoom: 13,
        pitch: 0,
        bearing: 0,
        maxPitch: 75,
        minZoom: 9,
        maxZoom: 19,
        bounds: boundsML,
        fitBoundsOptions: { padding: 24 },
        attributionControl: false,
      });
    } catch (err) {
      const detalle = err instanceof Error ? err.message : String(err);
      onFalloWebGLRef.current(
        `No se pudo iniciar el mapa 3D: el navegador no tiene WebGL2 disponible (${detalle}).`,
      );
      return;
    }
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-right");
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");

    const marcarColision = () => {
      colisionPendienteRef.current = true;
      map.triggerRepaint();
    };
    map.on("moveend", marcarColision);
    map.on("rotate", marcarColision);
    map.on("resize", marcarColision);
    const emisorCamara = crearEmisorCamara(
      () =>
        bloqueandoSyncRef.current || !onCambiarCamaraRef.current
          ? null
          : leerCamara(map),
      (camara) => onCambiarCamaraRef.current?.(camara),
    );
    map.on("move", (e) => {
      if (e.originalEvent) {
        onCancelarTourRef.current?.();
      }
      if (bloqueandoSyncRef.current || !onCambiarCamaraRef.current) return;
      emisorCamara.programar();
    });

    map.on("load", () => {
      map.on("sourcedata", (e) => {
        const ev = e as { sourceId?: string; tile?: unknown };
        if (ev.sourceId !== "osm" || !ev.tile) return;
        baseCargadaRef.current = true;
        erroresBaseRef.current = 0;
      });

      map.addSource("osm", {
        type: "raster",
        tiles: [meta.mapaBaseUrl ?? "https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
        tileSize: 256,
        attribution: "Mapa base © OpenStreetMap contributors",
      });
      map.addLayer({
        id: "mapa-base",
        type: "raster",
        source: "osm",
        layout: { visibility: "none" },
        paint: {
          "raster-saturation": -0.6,
          "raster-contrast": -0.05,
          "raster-brightness-min": 0.05,
          "raster-brightness-max": 1,
          "raster-fade-duration": 0,
        },
      });

      const capa = new CapaManzanas3D({ animarAgua: true });
      capaRef.current = capa;
      capa.alRenderizar = actualizarEtiquetas;
      capa.alCambiarAguaAnimada = (activa) => {
        contenedor.dataset.aguaAnimada = activa ? "1" : "0";
      };
      capa.alFallarTextura = () => {
        contenedor.dataset.terreno = "oculto";
        onFalloRelieveRef.current();
      };
      capa.alCargarTextura = () => onCargarRelieveRef.current();
      map.addLayer(capa);
      zoomRefEtiquetasRef.current = map.getZoom();
      listoRef.current = true;
      contenedor.dataset.pitch = "0.0";
      contenedor.dataset.aguaAnimada = "0";
      setListo((v) => v + 1);
    });

    map.on("pitchend", () => {
      contenedor.dataset.pitch = map.getPitch().toFixed(1);
    });

    map.on("error", (e) => {
      const ev = e as { sourceId?: string; error?: { name?: string } };
      if (ev.sourceId !== "osm" || !mostrarBaseRef.current) return;
      // Si OSM ya cargó alguna vez, los errores aislados al hacer zoom/pan no cambian de fondo.
      if (baseCargadaRef.current || ev.error?.name === "AbortError") return;
      erroresBaseRef.current += 1;
      if (erroresBaseRef.current >= 3) {
        erroresBaseRef.current = 0;
        onFalloRef.current();
      }
    });

    map.on("click", (e) => {
      const capa = capaRef.current;
      if (!capa) return;
      const indice = capa.seleccionar(
        e.point.x,
        e.point.y,
        map.getContainer().clientWidth,
        map.getContainer().clientHeight,
      );
      onSeleccionRef.current(null);
      onSeleccionarEdificioRef.current(
        indice === null ? null : (datosEdificiosRef.current?.edificios[indice] ?? null),
      );
    });

    map.on("mousemove", (e) => {
      const ahora = performance.now();
      if (ahora - ultimoHoverRef.current < 120) return;
      ultimoHoverRef.current = ahora;
      const capa = capaRef.current;
      if (!capa) return;
      const golpe = capa.intersectar(
        e.point.x,
        e.point.y,
        map.getContainer().clientWidth,
        map.getContainer().clientHeight,
      );
      onSeleccionRef.current(golpe ? `Manzana · ${anioRef.current}` : null);
    });

    map.on("mouseout", () => {
      onSeleccionRef.current(null);
    });

    return () => {
      emisorCamara.cancelar();
      listoRef.current = false;
      capaRef.current = null;
      etiquetasRef.current = [];
      map.remove();
      mapRef.current = null;
    };
    // El mapa se crea una sola vez; los props se leen mediante refs/efectos.
  }, [meta, actualizarEtiquetas]);

  useEffect(() => {
    if (!listoRef.current) return;
    const map = mapRef.current;
    if (!map) return;
    if (mostrarMapaBase) erroresBaseRef.current = 0;
    if (map.getLayer("mapa-base")) {
      map.setLayoutProperty("mapa-base", "visibility", mostrarMapaBase ? "visible" : "none");
    }
  }, [mostrarMapaBase, listo]);

  useEffect(() => {
    if (!listoRef.current) return;
    const map = mapRef.current;
    if (!map) return;
    map.easeTo({
      pitch: vista3D ? 55 : 0,
      bearing: vista3D ? -15 : 0,
      duration: 700,
    });
  }, [vista3D, listo]);

  useEffect(() => {
    if (!listoRef.current || resetKey === 0) return;
    const map = mapRef.current;
    if (!map) return;
    map.fitBounds(
      [
        [meta.bounds[0][1], meta.bounds[0][0]],
        [meta.bounds[1][1], meta.bounds[1][0]],
      ],
      { padding: 24, duration: 500 },
    );
  }, [resetKey, meta.bounds]);

  useEffect(() => {
    const capa = capaRef.current;
    if (!listoRef.current || !capa) return;
    if (!terreno) {
      capa.setTerreno(null);
      return;
    }
    const origen: [number, number] = [
      (meta.bounds[0][1] + meta.bounds[1][1]) / 2,
      (meta.bounds[0][0] + meta.bounds[1][0]) / 2,
    ];
    capa.setTerreno(construirTerreno(terreno, origen));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [terreno, listo]);

  useEffect(() => {
    const capa = capaRef.current;
    const contenedor = contenedorRef.current;
    if (!listoRef.current || !capa || !contenedor) return;
    const activo = !!relieve && !!terreno && !mostrarMapaBase && factorRelieve > 0;
    const variante = activo
      ? relieve?.variantes?.find((v) => v.url && Math.abs(v.factor - factorRelieve) < 1e-6)
      : undefined;
    const url = variante?.url
      ? rutaPublica(`data/${encodeURIComponent(meta.localidad)}/${variante.url}`)
      : null;
    capa.setTexturaTerreno(url);
    capa.setTerrenoVisible(!!terreno && !!url, factorRelieve);
    if (terreno && url) {
      const origen: [number, number] = [
        (meta.bounds[0][1] + meta.bounds[1][1]) / 2,
        (meta.bounds[0][0] + meta.bounds[1][0]) / 2,
      ];
      const factor = factorRelieve;
      const [[latMin, lonMin], [latMax, lonMax]] = terreno.bounds;
      const esquinas = [
        aMetrosLocales(lonMin, latMin, origen),
        aMetrosLocales(lonMax, latMin, origen),
        aMetrosLocales(lonMin, latMax, origen),
        aMetrosLocales(lonMax, latMax, origen),
      ];
      const xs = esquinas.map(([x]) => x);
      const ys = esquinas.map(([, y]) => y);
      capa.setTerrenoOclusion(
        (x, y) => {
          const [lon, lat] = metrosLocalesALonLat(x, y, origen);
          return (muestrearElevacion(terreno, lon, lat) - terreno.elevacionBase) * factor;
        },
        {
          minX: Math.min(...xs),
          maxX: Math.max(...xs),
          minY: Math.min(...ys),
          maxY: Math.max(...ys),
          minZ: (terreno.elevacionMin - terreno.elevacionBase) * factor,
          maxZ: (terreno.elevacionMax - terreno.elevacionBase) * factor,
        },
      );
    } else {
      capa.setTerrenoOclusion(null);
    }
    contenedor.dataset.relieve = activo && url ? String(factorRelieve) : "0";
    contenedor.dataset.relieveUrl = url ?? "";
    contenedor.dataset.terreno = !!terreno && !!url ? "visible" : "oculto";
  }, [relieve, terreno, factorRelieve, mostrarMapaBase, listo, meta.localidad, meta.bounds]);

  const mostrarManzanas = capasVisibles.has("012");

  useEffect(() => {
    const capa = capaRef.current;
    const contenedor = contenedorRef.current;
    if (!listoRef.current || !capa) return;
    if (!datos || !mostrarManzanas) {
      datosEdificiosRef.current = null;
      capa.setDatos(null);
      onSeleccionarEdificioRef.current(null);
      if (contenedor) contenedor.dataset.edificios = "0";
      return;
    }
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
    const id = window.setTimeout(() => {
      if (!listoRef.current || capaRef.current !== capa) return;
      const edificios = construirEdificiosSimulados(
        datos.features,
        { origen, exageracion, anio, elevacionBase },
        `${meta.localidad}:${anio}`,
      );
      datosEdificiosRef.current = edificios;
      const cambioAnio =
        ultimoAnioAnimRef.current !== null && ultimoAnioAnimRef.current !== anio;
      ultimoAnioAnimRef.current = anio;
      // Sin elevación (base z = 0) escalar z alrededor del origen es seguro;
      // con terreno la base varía y el escalado absoluto hundiría los edificios.
      capa.setDatos(edificios, animarTransicion && cambioAnio && !elevacionBase);
      colisionPendienteRef.current = true;
      onSeleccionarEdificioRef.current(null);
      if (contenedorRef.current) {
        contenedorRef.current.dataset.edificios = String(edificios.cantidadEdificios);
      }
    }, 40);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos, exageracion, factorRelieve, mostrarMapaBase, relieve, terreno, listo, mostrarManzanas, anio, meta.localidad, animarTransicion]);

  useEffect(() => {
    if (!listoRef.current) return;
    capaRef.current?.setResaltado(edificioSeleccionado);
  }, [edificioSeleccionado, listo]);

  useEffect(() => {
    if (!listoRef.current || !enfoque) return;
    const map = mapRef.current;
    if (!map) return;
    map.flyTo({
      center: [enfoque.lon, enfoque.lat],
      zoom: Math.max(map.getZoom(), 16.2),
      duration: 800,
      essential: true,
    });
    if (contenedorRef.current) {
      contenedorRef.current.dataset.enfoque = `${enfoque.lon.toFixed(6)},${enfoque.lat.toFixed(6)}`;
    }
  }, [enfoque, listo]);

  useEffect(() => {
    const capa = capaRef.current;
    const contenedor = etiquetasContenedorRef.current;
    if (!listoRef.current || !capa || !contenedor) return;
    const origen: [number, number] = [
      (meta.bounds[0][1] + meta.bounds[1][1]) / 2,
      (meta.bounds[0][0] + meta.bounds[1][0]) / 2,
    ];
    const relieveActivo = !!relieve && !!terreno && !mostrarMapaBase && factorRelieve > 0;
    const elevacion =
      relieveActivo && terreno
        ? (lon: number, lat: number) =>
            (muestrearElevacion(terreno, lon, lat) - terreno.elevacionBase) * factorRelieve
        : () => 0;
    const capasPorLayer = new Map(capasCorte.map((c) => [c.layer, c]));
    const vectorial = construirCapasVectoriales(datos?.features ?? [], {
      origen,
      capasVisibles,
      capasPorLayer,
      elevacion,
    });
    capa.setCapasVectoriales(vectorial);
    const mapaDiv = contenedorRef.current;
    if (mapaDiv) {
      mapaDiv.dataset.rellenos = vectorial.rellenos ? "1" : "0";
      mapaDiv.dataset.lineas = vectorial.lineas ? "1" : "0";
    }
    contenedor.replaceChildren();
    const etiquetasDatos = datos
      ? construirEtiquetas(datos.features, { origen, capasVisibles, capasPorLayer, elevacion })
      : [];
    const lista: EtiquetaDom[] = etiquetasDatos.map((dato) => {
      const jerarquia = claseJerarquiaEtiqueta(dato.layer, dato.esInsignia);
      const el = document.createElement("span");
      el.className = dato.esInsignia
        ? "etiqueta-mapa etiqueta-insignia"
        : `etiqueta-mapa etiqueta-${jerarquia}`;
      el.dataset.layer = dato.layer;
      el.dataset.tipo = dato.esInsignia ? "insignia" : "texto";
      el.dataset.jerarquia = jerarquia;
      el.dataset.rotacionBase = String(dato.rotacion);
      el.dataset.oculta = "0";
      el.title = dato.texto;
      if (dato.esInsignia) {
        const textoEl = document.createElement("span");
        textoEl.className = "etiqueta-insignia-texto";
        textoEl.textContent = dato.texto;
        el.appendChild(textoEl);
        el.style.setProperty("--acento-etiqueta", dato.color);
        el.setAttribute("role", "button");
        el.setAttribute("aria-label", `${dato.texto}. Acercar mapa`);
        el.tabIndex = 0;
        const activar = () => {
          const map = mapRef.current;
          if (!map) return;
          const [lon, lat] = metrosLocalesALonLat(dato.localX, dato.localY, origen);
          map.flyTo({
            center: [lon, lat],
            zoom: Math.max(map.getZoom(), 16.2),
            duration: 750,
            essential: true,
          });
        };
        el.addEventListener("click", (ev) => {
          ev.stopPropagation();
          activar();
        });
        el.addEventListener("keydown", (ev) => {
          if (ev.key !== "Enter" && ev.key !== " ") return;
          ev.preventDefault();
          ev.stopPropagation();
          activar();
        });
      } else {
        el.setAttribute("aria-hidden", "true");
        el.textContent = dato.texto;
        el.style.color = dato.color;
      }
      contenedor.appendChild(el);
      return {
        dato,
        jerarquia,
        el,
        x: Number.NaN,
        y: Number.NaN,
        zActual: dato.z,
        rotacion: dato.rotacion,
        ancho: 0,
        alto: 0,
        fontPx: 0,
        colisionVisible: false,
        oculta: false,
      };
    });
    etiquetasRef.current = lista;
    colisionPendienteRef.current = true;
    mapRef.current?.triggerRepaint();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos, capasVisibles, capasCorte, relieve, terreno, factorRelieve, mostrarMapaBase, listo]);

  useEffect(() => {
    const capa = capaRef.current;
    if (!listoRef.current || !capa) return;
    if (!datosFantasma) {
      capa.setFantasma(null);
      return;
    }
    const id = window.setTimeout(() => {
      if (capaRef.current !== capa) return;
      const origen: [number, number] = [
        (meta.bounds[0][1] + meta.bounds[1][1]) / 2,
        (meta.bounds[0][0] + meta.bounds[1][0]) / 2,
      ];
      const relieveActivo = !!relieve && !!terreno && !mostrarMapaBase && factorRelieve > 0;
      const elevacion =
        relieveActivo && terreno
          ? (lon: number, lat: number) =>
              (muestrearElevacion(terreno, lon, lat) - terreno.elevacionBase) * factorRelieve
          : () => 0;
      const huella = construirHuellaFantasma(datosFantasma.features, {
        origen,
        elevacion,
        colorRelleno: "#ffffff",
        colorBorde: "#ffffff",
      });
      capa.setFantasma(huella);
    }, 80);
    return () => window.clearTimeout(id);
  }, [datosFantasma, relieve, terreno, factorRelieve, mostrarMapaBase, listo, meta.bounds]);

  useEffect(() => {
    if (!listoRef.current || !tourDestino) return;
    const map = mapRef.current;
    if (!map) return;
    const { parada } = tourDestino;
    map.flyTo({
      center: [parada.lon, parada.lat],
      zoom: parada.zoom,
      pitch: parada.pitch,
      bearing: parada.bearing,
      duration: parada.duracionMs,
      essential: true,
    });
  }, [tourDestino, listo]);

  useEffect(() => {
    if (!listoRef.current || !camaraExterna) return;
    const map = mapRef.current;
    if (!map) return;
    bloqueandoSyncRef.current = true;
    try {
      aplicarCamara(map, camaraExterna);
    } finally {
      bloqueandoSyncRef.current = false;
    }
  }, [camaraExterna, listo]);

  useEffect(() => {
    if (
      exportarNonce === 0 ||
      exportarNonce === exportacionProcesadaRef.current ||
      !listoRef.current
    ) {
      return;
    }
    const map = mapRef.current;
    if (!map) return;
    exportacionProcesadaRef.current = exportarNonce;
    let hecho = false;
    const capturar = () => {
      if (hecho) return;
      hecho = true;
      try {
        const archivo = exportarMapaPng({
          canvasMapa: map.getCanvas(),
          contenedorEtiquetas: etiquetasContenedorRef.current,
          ciudad: meta.ciudad,
          anio: anioRef.current,
          tituloCorte: tituloCorteRef.current,
          tema: temaRef.current,
        });
        onExportarFinRef.current?.(archivo);
      } catch (err) {
        onExportarFinRef.current?.(
          null,
          err instanceof Error ? err.message : "No se pudo exportar la imagen.",
        );
      }
    };
    map.once("render", capturar);
    map.triggerRepaint();
    const fallbackId = window.setTimeout(capturar, 400);
    return () => {
      window.clearTimeout(fallbackId);
      map.off("render", capturar);
    };
  }, [exportarNonce, meta.ciudad, listo]);

  return (
    <>
      <div id="mapa" ref={contenedorRef} role="application" aria-label={`Mapa 3D del crecimiento urbano de ${meta.ciudad}`} />
      <div className="atmosfera" aria-hidden="true" />
      <div id="etiquetas-mapa" ref={etiquetasContenedorRef} role="group" aria-label="Etiquetas del mapa" />
    </>
  );
}
