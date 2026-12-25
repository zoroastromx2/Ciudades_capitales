#!/usr/bin/env python3
"""Genera el fondo de relieve (Copernicus DEM GLO-30) y el terreno 3D para el sitio."""
from __future__ import annotations

import argparse
import json
import math
import shutil
import tempfile
import urllib.request
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image
from rasterio.windows import bounds as wbounds
from rasterio.windows import from_bounds
from rasterio.windows import transform as wtransform

from publicacion import crear_staging, publicar_directorio


def tile_dem(bounds_meta: list, pad: float) -> tuple[str, str]:
    lat_min, lon_min = bounds_meta[0]
    lat_max, lon_max = bounds_meta[1]
    oeste, sur = lon_min - pad, lat_min - pad
    este, norte = lon_max + pad, lat_max + pad
    lat0 = math.floor(sur)
    lon0 = math.floor(oeste)
    if math.floor(norte) != lat0 or math.floor(este) != lon0:
        raise SystemExit("El área cruza más de un tile DEM de Copernicus; se requiere mosaico")
    lat_tag = f"N{lat0:02d}" if lat0 >= 0 else f"S{abs(lat0):02d}"
    lon_tag = f"E{lon0:03d}" if lon0 >= 0 else f"W{abs(lon0):03d}"
    dem_id = f"Copernicus_DSM_COG_10_{lat_tag}_00_{lon_tag}_00_DEM"
    url = f"https://copernicus-dem-30m.s3.amazonaws.com/{dem_id}/{dem_id}.tif"
    return url, f"copernicus_{lat_tag}_{lon_tag}.tif"


def leer_meta(out_dir: Path) -> dict:
    ruta = out_dir / "meta.json"
    if not ruta.is_file():
        raise SystemExit(f"meta.json no encontrado en {out_dir}")
    return json.loads(ruta.read_text(encoding="utf-8"))


def descargar(url: str, destino: Path, timeout: int = 180) -> None:
    if destino.exists() and destino.stat().st_size > 0:
        return
    destino.parent.mkdir(parents=True, exist_ok=True)
    parcial = destino.with_name(destino.name + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": "SIHCA-map/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r, open(parcial, "wb") as f:
            shutil.copyfileobj(r, f)
        if parcial.stat().st_size == 0:
            raise RuntimeError(f"Descarga vacía: {url}")
        parcial.replace(destino)
    except BaseException:
        parcial.unlink(missing_ok=True)
        raise


def escribir_json(ruta: Path, payload: dict) -> None:
    tmp = ruta.with_name(ruta.name + ".part")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    tmp.replace(ruta)


def _construir_en_directorio(
    out_dir: Path,
    bounds_meta: list,
    cache_dir: Path,
    pad: float = 0.05,
    exag_base: float = 4.0,
    factores: tuple[float, ...] = (0.5, 1.0, 1.5, 2.0),
    grid_terreno: int = 129,
) -> None:
    lat_min, lon_min = bounds_meta[0]
    lat_max, lon_max = bounds_meta[1]
    oeste, sur = lon_min - pad, lat_min - pad
    este, norte = lon_max + pad, lat_max + pad

    dem_url, dem_file = tile_dem(bounds_meta, pad)
    tile = cache_dir / dem_file
    descargar(dem_url, tile)

    def leer_tile():
        with rasterio.open(tile) as src:
            o = max(oeste, src.bounds.left + 0.001)
            su = max(sur, src.bounds.bottom + 0.001)
            es = min(este, src.bounds.right - 0.001)
            no = min(norte, src.bounds.top - 0.001)
            ventana = from_bounds(o, su, es, no, src.transform).round_offsets().round_lengths()
            datos = src.read(1, window=ventana).astype("float64")
            trans_local = wtransform(ventana, src.transform)
            w_local, s_local, e_local, n_local = wbounds(ventana, src.transform)
            return datos, trans_local, w_local, s_local, e_local, n_local

    try:
        z, trans, w, s, e, n = leer_tile()
    except Exception:
        tile.unlink(missing_ok=True)
        descargar(dem_url, tile)
        z, trans, w, s, e, n = leer_tile()

    bounds = [[round(s, 6), round(w, 6)], [round(n, 6), round(e, 6)]]
    lat_mid = (s + n) / 2.0
    xres = abs(trans.a) * 111320.0 * math.cos(math.radians(lat_mid))
    yres = abs(trans.e) * 110540.0
    drow, dcol = np.gradient(z, yres, xres)
    gx, gy = dcol, -drow

    azimut = math.radians(315.0)
    altitud = math.radians(45.0)
    lx = math.cos(altitud) * math.sin(azimut)
    ly = math.cos(altitud) * math.cos(azimut)
    lz = math.sin(altitud)
    base = np.array([238, 231, 218], dtype=float)
    tono_oscuro = np.array([120, 104, 86], dtype=float)
    tono_claro = np.array([255, 253, 246], dtype=float)

    nombres_variantes = {
        "hillshade.webp" if abs(f - 1.0) < 1e-9 else f"hillshade-{f:g}.webp"
        for f in factores
    }
    for viejo in out_dir.glob("hillshade*.webp"):
        if viejo.name not in nombres_variantes:
            viejo.unlink()
    for viejo in out_dir.glob("hillshade*.part"):
        viejo.unlink()

    variantes = [{"factor": 0, "url": None}]
    for factor in factores:
        exag = exag_base * factor
        nx, ny, nz = -gx * exag, -gy * exag, np.ones_like(z)
        norma = np.sqrt(nx * nx + ny * ny + nz * nz)
        sombra = (nx * lx + ny * ly + nz * lz) / norma
        delta = sombra - lz

        k = 2.0
        oscuro = np.clip(-delta * k, 0.0, 1.0)
        claro = np.clip(delta * k, 0.0, 1.0)
        rgb = (
            base[None, None, :] * (1.0 - oscuro - claro)[..., None]
            + tono_oscuro[None, None, :] * oscuro[..., None]
            + tono_claro[None, None, :] * claro[..., None]
        )
        img = Image.fromarray(np.clip(rgb, 0, 255).astype("uint8"), "RGB")
        img = img.resize((img.width * 2, img.height * 2), Image.LANCZOS)
        nombre = "hillshade.webp" if abs(factor - 1.0) < 1e-9 else f"hillshade-{factor:g}.webp"
        webp_path = out_dir / nombre
        tmp = webp_path.with_name(webp_path.name + ".part")
        img.save(tmp, format="WEBP", quality=82, method=6)
        tmp.replace(webp_path)
        variantes.append({"factor": factor, "url": nombre})
        print(f"hillshade {factor:g}x: {img.width}x{img.height}, {webp_path.stat().st_size / 1024:.0f} KB")

    escribir_json(
        out_dir / "hillshade.json",
        {
            "fuente": "Copernicus DEM GLO-30 (ESA)",
            "bounds": bounds,
            "variantes": sorted(variantes, key=lambda v: v["factor"]),
        },
    )

    # Malla de elevaciones para el terreno 3D (filas de norte a sur).
    z_img = Image.fromarray(z.astype("float32"), mode="F")
    z_grid = np.asarray(z_img.resize((grid_terreno, grid_terreno), Image.Resampling.BILINEAR), dtype="float32")
    elevaciones = np.rint(z_grid).astype(int)
    base_idx = grid_terreno // 2
    elevacion_base = int(elevaciones[base_idx, base_idx])
    terreno = {
        "fuente": "Copernicus DEM GLO-30 (ESA)",
        "bounds": bounds,
        "ancho": grid_terreno,
        "alto": grid_terreno,
        "elevacionBase": elevacion_base,
        "elevacionMin": int(elevaciones.min()),
        "elevacionMax": int(elevaciones.max()),
        "elevaciones": elevaciones.flatten().tolist(),
    }
    escribir_json(out_dir / "terreno.json", terreno)
    print(
        f"terreno: {grid_terreno}x{grid_terreno}, base={elevacion_base} m, "
        f"rango={terreno['elevacionMin']}..{terreno['elevacionMax']} m, "
        f"{(out_dir / 'terreno.json').stat().st_size / 1024:.0f} KB"
    )


def construir_contexto(
    out_dir: Path,
    bounds_meta: list,
    cache_dir: Path,
    pad: float = 0.05,
    exag_base: float = 4.0,
    factores: tuple[float, ...] = (0.5, 1.0, 1.5, 2.0),
    grid_terreno: int = 129,
) -> None:
    final = out_dir.resolve()
    staging = crear_staging(final)
    try:
        _construir_en_directorio(
            staging,
            bounds_meta,
            cache_dir,
            pad=pad,
            exag_base=exag_base,
            factores=factores,
            grid_terreno=grid_terreno,
        )
        publicar_directorio(staging, final)
    finally:
        if staging.exists():
            shutil.rmtree(staging, ignore_errors=True)


def main() -> None:
    ap = argparse.ArgumentParser(description="Genera variantes de hillshade y terreno 3D para el sitio SIHCA")
    ap.add_argument("--out", type=Path, default=Path("web/public/data"))
    ap.add_argument("--cache", type=Path, default=Path(tempfile.gettempdir()) / "sihca_contexto")
    ap.add_argument("--exag-base", type=float, default=4.0)
    ap.add_argument("--factores", default="0.5,1,1.5,2")
    args = ap.parse_args()
    factores = tuple(float(x) for x in args.factores.split(",") if x.strip())
    if not factores:
        raise SystemExit("Lista de factores vacía")
    meta = leer_meta(args.out)
    construir_contexto(args.out, meta["bounds"], args.cache, exag_base=args.exag_base, factores=factores)


if __name__ == "__main__":
    main()
