"use client";

import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import { CapaManzanas3D } from "@/lib/capa3d";
import { rutaPublica } from "@/lib/datos";
import { construirPrismasManzanas } from "@/lib/prismas";
import { construirTerreno, muestrearElevacion } from "@/lib/terreno";
import type { FeatureCollection, HillshadeMeta, Meta, TerrenoDem } from "@/lib/tipos";

interface Props {
  meta: Meta;
  relieve: HillshadeMeta | null;
  terreno: TerrenoDem | null;
  datos: FeatureCollection | null;
  anio: string;
  mostrarMapaBase: boolean;
  vista3D: boolean;
  exageracion: number;
  factorRelieve: number;
  resetKey: number;
  onFalloMapaBase: () => void;
  onSeleccion: (texto: string | null) => void;
}

export default function Mapa3D({
  meta,
  relieve,
  terreno,
  datos,
  anio,
  mostrarMapaBase,
  vista3D,
  exageracion,
  factorRelieve,
  resetKey,
  onFalloMapaBase,
  onSeleccion,
}: Props) {
  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const capaRef = useRef<CapaManzanas3D | null>(null);
  const listoRef = useRef(false);
  const erroresBaseRef = useRef(0);
  const baseCargadaRef = useRef(false);
  const mostrarBaseRef = useRef(mostrarMapaBase);
  const anioRef = useRef(anio);
  const onFalloRef = useRef(onFalloMapaBase);
  const onSeleccionRef = useRef(onSeleccion);
  const ultimoHoverRef = useRef(0);
  const [listo, setListo] = useState(0);

  useEffect(() => {
    mostrarBaseRef.current = mostrarMapaBase;
  }, [mostrarMapaBase]);
  useEffect(() => {
    anioRef.current = anio;
  }, [anio]);
  useEffect(() => {
    onFalloRef.current = onFalloMapaBase;
  }, [onFalloMapaBase]);
  useEffect(() => {
    onSeleccionRef.current = onSeleccion;
  }, [onSeleccion]);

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
    const map = new maplibregl.Map({
      container: contenedor,
      style: {
        version: 8,
        sources: {},
        layers: [
          {
            id: "fondo",
            type: "background",
            paint: { "background-color": "#eee7da" },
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
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-right");
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");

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

      const capa = new CapaManzanas3D();
      capaRef.current = capa;
      map.addLayer(capa);
      listoRef.current = true;
      contenedor.dataset.pitch = "0.0";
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
      const golpe = capa.intersectar(
        e.point.x,
        e.point.y,
        map.getContainer().clientWidth,
        map.getContainer().clientHeight,
      );
      onSeleccionRef.current(golpe ? `Manzana · ${anioRef.current}` : null);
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
      listoRef.current = false;
      capaRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // El mapa se crea una sola vez; los props se leen mediante refs/efectos.
  }, [meta]);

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
    const url = variante?.url ? rutaPublica(`data/${variante.url}`) : null;
    capa.setTexturaTerreno(url);
    capa.setTerrenoVisible(!!terreno && !!url, factorRelieve);
    contenedor.dataset.relieve = activo && url ? String(factorRelieve) : "0";
    contenedor.dataset.relieveUrl = url ?? "";
    contenedor.dataset.terreno = !!terreno && !!url ? "visible" : "oculto";
  }, [relieve, terreno, factorRelieve, mostrarMapaBase, listo]);

  useEffect(() => {
    const capa = capaRef.current;
    if (!listoRef.current || !capa) return;
    if (!datos) {
      capa.setDatos(null);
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
    const prismas = construirPrismasManzanas(datos.features, { origen, exageracion, elevacionBase });
    capa.setDatos(prismas);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos, exageracion, factorRelieve, mostrarMapaBase, relieve, terreno, listo]);

  return <div id="mapa" ref={contenedorRef} role="application" aria-label="Mapa 3D del crecimiento urbano de Aguascalientes" />;
}
