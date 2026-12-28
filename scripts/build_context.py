#!/usr/bin/env python3
"""Genera el fondo de relieve (Copernicus DEM GLO-30) y el terreno 3D para el sitio."""
from __future__ import annotations

import argparse
import math
import shutil
import tempfile
import urllib.request
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image
from rasterio.transform import from_origin
from rasterio.windows import Window, bounds as wbounds
from rasterio.windows import from_bounds
from rasterio.windows import transform as wtransform

from publicacion import crear_staging, escribir_json_gz, leer_json_gz, publicar_directorio


class ErrorCoberturaDem(RuntimeError):
    """El mosaico de tiles no cubre todo el recorte solicitado."""


def _tile_dem_por_indice(lat0: int, lon0: int) -> tuple[str, str]:
    lat_tag = f"N{lat0:02d}" if lat0 >= 0 else f"S{abs(lat0):02d}"
    lon_tag = f"E{lon0:03d}" if lon0 >= 0 else f"W{abs(lon0):03d}"
    dem_id = f"Copernicus_DSM_COG_10_{lat_tag}_00_{lon_tag}_00_DEM"
    url = f"https://copernicus-dem-30m.s3.amazonaws.com/{dem_id}/{dem_id}.tif"
    return url, f"copernicus_{lat_tag}_{lon_tag}.tif"


def tiles_dem(bounds_meta: list, pad: float) -> list[tuple[str, str]]:
    lat_min, lon_min = bounds_meta[0]
    lat_max, lon_max = bounds_meta[1]
    oeste, sur = lon_min - pad, lat_min - pad
    este, norte = lon_max + pad, lat_max + pad
    if oeste >= este or sur >= norte:
        raise SystemExit("bounds inválidos para el DEM")
    lat0 = math.floor(sur)
    lat1 = math.ceil(norte) - 1
    lon0 = math.floor(oeste)
    lon1 = math.ceil(este) - 1
    if lat0 > lat1 or lon0 > lon1:
        raise SystemExit("bounds inválidos para el DEM")
    return [
        _tile_dem_por_indice(lat, lon)
        for lat in range(lat0, lat1 + 1)
        for lon in range(lon0, lon1 + 1)
    ]


def tile_dem(bounds_meta: list, pad: float) -> tuple[str, str]:
    tiles = tiles_dem(bounds_meta, pad)
    if len(tiles) != 1:
        raise SystemExit("El área cruza más de un tile DEM de Copernicus")
    return tiles[0]


def leer_meta(out_dir: Path) -> dict:
    ruta = out_dir / "meta.json.gz"
    if not ruta.is_file():
        raise SystemExit(f"meta.json.gz no encontrado en {out_dir}")
    return leer_json_gz(ruta)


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


def _construir_en_directorio(
    out_dir: Path,
    bounds_meta: list,
    cache_dir: Path,
    pad: float = 0.05,
    exag_base: float = 4.0,
    factores: tuple[float, ...] = (0.5, 1.0, 1.5, 2.0),
    grid_terreno: int = 257,
    calidad_webp: int = 82,
) -> None:
    if grid_terreno < 2:
        raise SystemExit("La malla del terreno debe tener al menos 2x2")
    lat_min, lon_min = bounds_meta[0]
    lat_max, lon_max = bounds_meta[1]
    oeste, sur = lon_min - pad, lat_min - pad
    este, norte = lon_max + pad, lat_max + pad

    dem_tiles = tiles_dem(bounds_meta, pad)
    tiles = [cache_dir / dem_file for _, dem_file in dem_tiles]
    for dem_url, dem_file in dem_tiles:
        descargar(dem_url, cache_dir / dem_file)

    def leer_tile(ruta: Path):
        with rasterio.open(ruta) as src:
            o = max(oeste, src.bounds.left + 0.001)
            su = max(sur, src.bounds.bottom + 0.001)
            es = min(este, src.bounds.right - 0.001)
            no = min(norte, src.bounds.top - 0.001)
            ventana = from_bounds(o, su, es, no, src.transform).round_offsets().round_lengths()
            datos = src.read(1, window=ventana).astype("float64")
            trans_local = wtransform(ventana, src.transform)
            w_local, s_local, e_local, n_local = wbounds(ventana, src.transform)
            return datos, trans_local, w_local, s_local, e_local, n_local

    def leer_dem():
        if len(tiles) == 1:
            return leer_tile(tiles[0])
        fuentes = [rasterio.open(ruta) for ruta in tiles]
        try:
            o = max(oeste, min(src.bounds.left for src in fuentes) + 0.001)
            su = max(sur, min(src.bounds.bottom for src in fuentes) + 0.001)
            es = min(este, max(src.bounds.right for src in fuentes) - 0.001)
            no = min(norte, max(src.bounds.top for src in fuentes) - 0.001)
            res_x = abs(fuentes[0].transform.a)
            res_y = abs(fuentes[0].transform.e)
            col0 = math.floor(o / res_x + 1e-6)
            col1 = math.ceil(es / res_x - 1e-6)
            fila_n = math.ceil(no / res_y - 1e-6)
            fila_s = math.floor(su / res_y + 1e-6)
            ancho = col1 - col0
            alto = fila_n - fila_s
            datos = np.full((alto, ancho), np.nan, dtype="float64")
            for src in fuentes:
                x0 = round(src.bounds.left / res_x) - col0
                x1 = x0 + src.width
                y0 = fila_n - round(src.bounds.top / res_y)
                y1 = y0 + src.height
                dx0, dx1 = max(0, x0), min(ancho, x1)
                dy0, dy1 = max(0, y0), min(alto, y1)
                if dx0 >= dx1 or dy0 >= dy1:
                    continue
                ventana = Window(dx0 - x0, dy0 - y0, dx1 - dx0, dy1 - dy0)
                datos[dy0:dy1, dx0:dx1] = src.read(1, window=ventana).astype("float64")
            if np.isnan(datos).any():
                raise ErrorCoberturaDem("Los tiles DEM no cubren todo el recorte solicitado")
            w_local = col0 * res_x
            e_local = col1 * res_x
            n_local = fila_n * res_y
            s_local = fila_s * res_y
            trans_local = from_origin(w_local, n_local, res_x, res_y)
            return datos, trans_local, w_local, s_local, e_local, n_local
        finally:
            for src in fuentes:
                src.close()

    try:
        z, trans, w, s, e, n = leer_dem()
    except ErrorCoberturaDem:
        raise
    except Exception:
        for ruta in tiles:
            ruta.unlink(missing_ok=True)
        for dem_url, dem_file in dem_tiles:
            descargar(dem_url, cache_dir / dem_file)
        z, trans, w, s, e, n = leer_dem()

    bounds = [[round(s, 6), round(w, 6)], [round(n, 6), round(e, 6)]]
    lat_mid = (s + n) / 2.0
    metros_por_grado = 6378137.0 * math.pi / 180.0
    xres = abs(trans.a) * metros_por_grado * math.cos(math.radians(lat_mid))
    yres = abs(trans.e) * metros_por_grado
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
        img.save(tmp, format="WEBP", quality=calidad_webp, method=6)
        tmp.replace(webp_path)
        variantes.append({"factor": factor, "url": nombre})
        print(f"hillshade {factor:g}x: {img.width}x{img.height}, {webp_path.stat().st_size / 1024:.0f} KB")

    for viejo in ("hillshade.json", "terreno.json"):
        ruta_vieja = out_dir / viejo
        if ruta_vieja.exists():
            ruta_vieja.unlink()
    escribir_json_gz(
        out_dir / "hillshade.json.gz",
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
    escribir_json_gz(out_dir / "terreno.json.gz", terreno)
    print(
        f"terreno: {grid_terreno}x{grid_terreno}, base={elevacion_base} m, "
        f"rango={terreno['elevacionMin']}..{terreno['elevacionMax']} m, "
        f"{(out_dir / 'terreno.json.gz').stat().st_size / 1024:.0f} KB"
    )


def construir_contexto(
    out_dir: Path,
    bounds_meta: list,
    cache_dir: Path,
    pad: float = 0.05,
    exag_base: float = 4.0,
    factores: tuple[float, ...] = (0.5, 1.0, 1.5, 2.0),
    grid_terreno: int = 257,
    calidad_webp: int = 82,
) -> None:
    if not 1 <= calidad_webp <= 100:
        raise SystemExit("La calidad WebP debe estar entre 1 y 100")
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
            calidad_webp=calidad_webp,
        )
        publicar_directorio(staging, final)
    finally:
        if staging.exists():
            shutil.rmtree(staging, ignore_errors=True)


def main() -> None:
    ap = argparse.ArgumentParser(description="Genera variantes de hillshade y terreno 3D para el sitio SIHCA")
    ap.add_argument("--out", type=Path, required=True, help="Carpeta de una ciudad (con meta.json.gz)")
    ap.add_argument("--cache", type=Path, default=Path(tempfile.gettempdir()) / "sihca_contexto")
    ap.add_argument("--exag-base", type=float, default=4.0)
    ap.add_argument("--factores", default="0.5,1,1.5,2")
    ap.add_argument("--grid", type=int, default=257, help="Resolución NxN de la malla del terreno")
    ap.add_argument("--calidad-webp", type=int, default=82, help="Calidad WebP de hillshade (1-100)")
    args = ap.parse_args()
    factores = tuple(float(x) for x in args.factores.split(",") if x.strip())
    if not factores:
        raise SystemExit("Lista de factores vacía")
    meta = leer_meta(args.out)
    construir_contexto(
        args.out,
        meta["bounds"],
        args.cache,
        exag_base=args.exag_base,
        factores=factores,
        grid_terreno=args.grid,
        calidad_webp=args.calidad_webp,
    )


if __name__ == "__main__":
    main()
