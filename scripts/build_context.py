#!/usr/bin/env python3
"""Genera el fondo de relieve (Copernicus DEM GLO-30) y la capa de actualidad (OpenStreetMap)."""
from __future__ import annotations

import argparse
import json
import math
import shutil
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image
from rasterio.windows import bounds as wbounds
from rasterio.windows import from_bounds
from rasterio.windows import transform as wtransform

DEM_URL = (
    "https://copernicus-dem-30m.s3.amazonaws.com/"
    "Copernicus_DSM_COG_10_N21_00_W103_00_DEM/"
    "Copernicus_DSM_COG_10_N21_00_W103_00_DEM.tif"
)
DEM_FILE = "copernicus_N21_W103.tif"
OVERPASS_ENDPOINTS = [
    "https://overpass.kumi.systems/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass-api.de/api/interpreter",
]


def leer_meta(out_dir: Path) -> dict:
    texto = (out_dir / "meta.js").read_text(encoding="utf-8")
    prefijo = "window.SIHCA_META = "
    if not texto.startswith(prefijo):
        raise SystemExit(f"meta.js inesperado en {out_dir}")
    return json.loads(texto[len(prefijo):].strip().rstrip(";"))


def descargar(url: str, destino: Path, timeout: int = 180) -> None:
    if destino.exists() and destino.stat().st_size > 0:
        return
    destino.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "SIHCA-map/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as r, open(destino, "wb") as f:
        shutil.copyfileobj(r, f)


def construir_hillshade(out_dir: Path, bounds_meta: list, cache_dir: Path, pad: float = 0.05, exag: float = 4.0) -> None:
    lat_min, lon_min = bounds_meta[0]
    lat_max, lon_max = bounds_meta[1]
    oeste, sur = lon_min - pad, lat_min - pad
    este, norte = lon_max + pad, lat_max + pad

    tile = cache_dir / DEM_FILE
    descargar(DEM_URL, tile)
    with rasterio.open(tile) as src:
        oeste = max(oeste, src.bounds.left + 0.001)
        sur = max(sur, src.bounds.bottom + 0.001)
        este = min(este, src.bounds.right - 0.001)
        norte = min(norte, src.bounds.top - 0.001)
        ventana = from_bounds(oeste, sur, este, norte, src.transform).round_offsets().round_lengths()
        z = src.read(1, window=ventana).astype("float64")
        trans = wtransform(ventana, src.transform)
        w, s, e, n = wbounds(ventana, src.transform)

    lat_mid = (s + n) / 2.0
    xres = abs(trans.a) * 111320.0 * math.cos(math.radians(lat_mid))
    yres = abs(trans.e) * 110540.0
    drow, dcol = np.gradient(z, yres, xres)
    gx, gy = dcol, -drow
    nx, ny, nz = -gx * exag, -gy * exag, np.ones_like(z)
    norma = np.sqrt(nx * nx + ny * ny + nz * nz)

    azimut = math.radians(315.0)
    altitud = math.radians(45.0)
    lx = math.cos(altitud) * math.sin(azimut)
    ly = math.cos(altitud) * math.cos(azimut)
    lz = math.sin(altitud)
    sombra = (nx * lx + ny * ly + nz * lz) / norma
    delta = sombra - lz

    k = 2.0
    oscuro = np.clip(-delta * k, 0.0, 1.0)
    claro = np.clip(delta * k, 0.0, 1.0)
    base = np.array([238, 231, 218], dtype=float)
    tono_oscuro = np.array([120, 104, 86], dtype=float)
    tono_claro = np.array([255, 253, 246], dtype=float)
    rgb = (
        base[None, None, :] * (1.0 - oscuro - claro)[..., None]
        + tono_oscuro[None, None, :] * oscuro[..., None]
        + tono_claro[None, None, :] * claro[..., None]
    )
    img = Image.fromarray(np.clip(rgb, 0, 255).astype("uint8"), "RGB")
    img = img.resize((img.width * 2, img.height * 2), Image.LANCZOS)
    img.save(out_dir / "hillshade.webp", quality=82, method=6)

    payload = {
        "url": "data/hillshade.webp",
        "bounds": [[round(s, 6), round(w, 6)], [round(n, 6), round(e, 6)]],
        "fuente": "Copernicus DEM GLO-30 (ESA)",
    }
    (out_dir / "hillshade.js").write_text(
        "window.SIHCA_HILLSHADE = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    print(f"hillshade: {img.width}x{img.height}, {(out_dir / 'hillshade.webp').stat().st_size / 1024:.0f} KB, bounds={payload['bounds']}")


def construir_actualidad(out_dir: Path, bounds_meta: list, pad: float = 0.04) -> None:
    lat_min, lon_min = bounds_meta[0]
    lat_max, lon_max = bounds_meta[1]
    sur, oeste = lat_min - pad, lon_min - pad
    norte, este = lat_max + pad, lon_max + pad
    consulta = f"""[out:json][timeout:90];
way["landuse"~"residential|commercial|industrial|retail|construction|military|quarry"]({sur:.4f},{oeste:.4f},{norte:.4f},{este:.4f});
out geom;"""

    data = None
    ultimo_error = None
    for endpoint in OVERPASS_ENDPOINTS:
        for intento in range(2):
            try:
                req = urllib.request.Request(
                    endpoint,
                    data=urllib.parse.urlencode({"data": consulta}).encode(),
                    headers={"User-Agent": "SIHCA-map/1.0"},
                )
                with urllib.request.urlopen(req, timeout=120) as r:
                    data = json.loads(r.read().decode("utf-8"))
                break
            except Exception as err:  # noqa: BLE001
                ultimo_error = err
                time.sleep(2)
        if data is not None:
            break
    if data is None:
        raise SystemExit(f"No se pudo consultar Overpass: {ultimo_error}")

    features = []
    for el in data.get("elements", []):
        if el.get("type") != "way":
            continue
        geom = el.get("geometry") or []
        if len(geom) < 4:
            continue
        if geom[0]["lat"] != geom[-1]["lat"] or geom[0]["lon"] != geom[-1]["lon"]:
            continue
        coords = [[round(p["lon"], 6), round(p["lat"], 6)] for p in geom]
        if len(coords) < 4:
            continue
        features.append({
            "type": "Feature",
            "properties": {"landuse": (el.get("tags") or {}).get("landuse", "")},
            "geometry": {"type": "Polygon", "coordinates": [coords]},
        })

    payload = {
        "type": "FeatureCollection",
        "fuente": "OpenStreetMap (ODbL)",
        "fecha": data.get("osm3s", {}).get("timestamp_osm_base", ""),
        "features": features,
    }
    (out_dir / "actualidad.js").write_text(
        "window.SIHCA_ACTUALIDAD = " + json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )
    print(f"actualidad: {len(features)} polígonos OSM, {payload['fecha']}, {(out_dir / 'actualidad.js').stat().st_size / 1024:.0f} KB")


def main() -> None:
    ap = argparse.ArgumentParser(description="Genera hillshade y capa de actualidad para el sitio SIHCA")
    ap.add_argument("--out", type=Path, default=Path("site/data"))
    ap.add_argument("--cache", type=Path, default=Path(tempfile.gettempdir()) / "sihca_contexto")
    args = ap.parse_args()
    meta = leer_meta(args.out)
    construir_hillshade(args.out, meta["bounds"], args.cache)
    construir_actualidad(args.out, meta["bounds"])


if __name__ == "__main__":
    main()
