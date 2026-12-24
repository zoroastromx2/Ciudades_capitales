"use client";

import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import { CapaManzanas3D } from "@/lib/capa3d";
import { rutaPublica } from "@/lib/datos";
import type { FeatureCollection, HillshadeMeta, Meta } from "@/lib/tipos";
import { construirPrismasManzanas } from "@/lib/prismas";

interface Props {
  meta: Meta;
  relieve: HillshadeMeta | null;
  datos: FeatureCollection | null;
  anio: string;
  mostrarMapaBase: boolean;
  vista3D: boolean;
  exageracion: number;
  resetKey: number;
  onFalloMapaBase: () => void;
  onSeleccion: (texto: string | null) => void;
}

export default function Mapa3D({
  meta,
  relieve,
  datos,
  anio,
  mostrarMapaBase,
  vista3D,
  exageracion,
  resetKey,
  onFalloMapaBase,
  onSeleccion,
}: Props) {
  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const capaRef = useRef<CapaManzanas3D | null>(null);
  const listoRef = useRef(false);
  const erroresBaseRef = useRef(0);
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
      if (relieve) {
        const [[sur, oeste], [norte, este]] = relieve.bounds;
        map.addSource("relieve", {
          type: "image",
          url: rutaPublica(`data/${relieve.url}`),
          coordinates: [
            [oeste, norte],
            [este, norte],
            [este, sur],
            [oeste, sur],
          ],
        });
        map.addLayer({
          id: "relieve",
          type: "raster",
          source: "relieve",
          paint: { "raster-opacity": 1, "raster-fade-duration": 0 },
        });
      }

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
      const fuente = (e as { sourceId?: string }).sourceId;
      if (fuente !== "osm" || !mostrarBaseRef.current) return;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta]);

  useEffect(() => {
    if (!listoRef.current) return;
    const map = mapRef.current;
    if (!map) return;
    const mostrarBase = mostrarMapaBase;
    if (mostrarBase) erroresBaseRef.current = 0;
    if (relieve && map.getLayer("relieve")) {
      map.setLayoutProperty("relieve", "visibility", mostrarBase ? "none" : "visible");
    }
    if (map.getLayer("mapa-base")) {
      map.setLayoutProperty("mapa-base", "visibility", mostrarBase ? "visible" : "none");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    if (!datos) {
      capa.setDatos(null);
      return;
    }
    const origen: [number, number] = [
      (meta.bounds[0][1] + meta.bounds[1][1]) / 2,
      (meta.bounds[0][0] + meta.bounds[1][0]) / 2,
    ];
    const prismas = construirPrismasManzanas(datos.features, { origen, exageracion });
    capa.setDatos(prismas);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos, exageracion, listo]);

  return <div id="mapa" ref={contenedorRef} role="application" aria-label="Mapa 3D del crecimiento urbano de Aguascalientes" />;
}
