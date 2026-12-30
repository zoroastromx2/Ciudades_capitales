#!/usr/bin/env python3
"""Genera los datos estáticos JSON (web/public/data/*.json) desde el export parquet de SIHCA."""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
from pathlib import Path

import duckdb

from publicacion import crear_staging, escribir_json_gz, publicar_directorio

DEFAULT_SOURCE = os.environ.get("SIHCA_SOURCE")

# Gráfico decorativo (cerro/cruz) repetido en layer 012 en todos los cortes de cada ciudad:
# 2 arcos (tabla A) + 13 polilíneas de 2 vértices (tabla P) alrededor del título del mapa.
CIUDADES = {
    "AGUASCA": {
        "nombre": "Aguascalientes",
        "simbolo_arcos": ((771543.6494426727, 2429638.6216011047), (772572.3507509232, 2429719.29120636)),
        "simbolo_polilinea_bbox": (771200.0, 2428200.0, 772900.0, 2429700.0),
    },
    "MEXICALI": {
        "nombre": "Mexicali",
        "aliases": ("baja-california",),
        "simbolo_arcos": (),
    },
    "LAPAZ": {
        "nombre": "La Paz",
        "aliases": ("baja-california-sur",),
        "simbolo_arcos": (
            (566207.8523015976, 2675304.8271980286),
            (567236.553609848, 2675385.4968032837),
        ),
        "simbolo_polilinea_bbox": (565840.0, 2673905.0, 567560.0, 2675305.0),
    },
    "CAMPECHE": {
        "nombre": "Campeche",
        "simbolo_arcos": (
            (754378.378320694, 2202103.142250061),
            (755407.0800170898, 2202183.813228607),
        ),
        "simbolo_polilinea_bbox": (754035.0, 2200665.0, 755735.0, 2202165.0),
    },
    "SALTILLO": {
        "nombre": "Saltillo",
        "aliases": ("coahuila",),
        "simbolo_arcos": (
            (290014.1980948448, 2825837.946281433),
            (291557.2506389618, 2825958.952747345),
        ),
        "simbolo_polilinea_bbox": (289480.0, 2823750.0, 292030.0, 2825830.0),
    },
    "HERMOSIL": {
        "nombre": "Hermosillo",
        "aliases": ("sonora",),
        "simbolo_arcos": (
            (493178.29635190964, 3224244.514842987),
            (494206.99766016006, 3224325.1844444275),
        ),
        "simbolo_polilinea_bbox": (492800.0, 3222850.0, 494550.0, 3224250.0),
    },
    "CDMX": {
        "nombre": "Ciudad de México",
        "fuente": "Distrito",
        "slug": "cdmx",
        "simbolos": {
            "01": {
                "simbolo_arcos": (
                    (487954.4155597687, 2151421.8640937805),
                    (488468.7664079666, 2151462.1995811462),
                ),
                "simbolo_polilinea_bbox": (487700.0, 2150650.0, 488700.0, 2151450.0),
            },
            "02": {
                "simbolo_arcos": (
                    (487520.1357331276, 2151444.677116394),
                    (488034.4865808487, 2151485.0126037598),
                ),
                "simbolo_polilinea_bbox": (487300.0, 2150700.0, 488250.0, 2151500.0),
            },
            "03": {
                "simbolo_arcos": (
                    (488039.06008195877, 2151479.0863876343),
                    (488553.4109301567, 2151519.421875),
                ),
                "simbolo_polilinea_bbox": (487800.0, 2150750.0, 488770.0, 2151520.0),
            },
            "04": {
                "simbolo_arcos": (
                    (487172.69696092606, 2151197.785381317),
                    (487687.047809124, 2151238.120868683),
                ),
                "simbolo_polilinea_bbox": (486950.0, 2150450.0, 487900.0, 2151240.0),
            },
            "05": {
                "simbolo_arcos": (
                    (487540.3644089699, 2151309.747936249),
                    (488054.7152571678, 2151350.0834236145),
                ),
                "simbolo_polilinea_bbox": (487300.0, 2150550.0, 488270.0, 2151350.0),
            },
            "06": {
                "simbolo_arcos": (
                    (487419.08653211594, 2151269.609275818),
                    (487933.43737983704, 2151309.9447631836),
                ),
                "simbolo_polilinea_bbox": (487180.0, 2150520.0, 488150.0, 2151320.0),
            },
            "07": {
                "simbolo_arcos": (
                    (487447.95875406265, 2151199.4151268005),
                    (487962.30960178375, 2151239.7506141663),
                ),
                "simbolo_polilinea_bbox": (487220.0, 2150450.0, 488180.0, 2151250.0),
            },
            "08": {
                "simbolo_arcos": (
                    (487304.38163614273, 2151636.039089203),
                    (487818.73248386383, 2151676.3745765686),
                ),
                "simbolo_polilinea_bbox": (487070.0, 2150890.0, 488030.0, 2151690.0),
            },
            "09": {
                "simbolo_arcos": (
                    (487516.6489620209, 2151540.975177765),
                    (488031.0006, 2151581.3107),
                ),
                "simbolo_polilinea_bbox": (487300.0, 2150800.0, 488250.0, 2151700.0),
            },
            "10": {
                "simbolo_arcos": (),
                "simbolo_polilinea_bbox": (481600.0, 2151380.0, 482740.0, 2152300.0),
            },
            "11": {
                "simbolo_arcos": (),
                "simbolo_polilinea_bbox": (489100.0, 2152900.0, 491700.0, 2153500.0),
            },
        },
    },
    "GUADALA": {
        "nombre": "Guadalajara",
        "simbolo_arcos": (
            (666753.7, 2294100.9),
            (667782.4, 2294181.6),
        ),
        "simbolo_polilinea_bbox": (666300.0, 2292600.0, 668200.0, 2294200.0),
    },
    "MONTERRE": {
        "nombre": "Monterrey",
        "correcciones_titulo": {"Ciudad Monterrey": "Ciudad de Monterrey"},
        "simbolos": {
            "01": {"simbolo_arcos": (), "simbolo_polilinea_bbox": (359220.0, 2855780.0, 360960.0, 2856180.0)},
            "02": {"simbolo_arcos": (), "simbolo_polilinea_bbox": (358260.0, 2855770.0, 360000.0, 2856170.0)},
            "03": {"simbolo_arcos": (), "simbolo_polilinea_bbox": (358980.0, 2856280.0, 360720.0, 2856680.0)},
            "04": {"simbolo_arcos": (), "simbolo_polilinea_bbox": (358950.0, 2856750.0, 360680.0, 2857150.0)},
            "05": {"simbolo_arcos": (), "simbolo_polilinea_bbox": (358950.0, 2857070.0, 360680.0, 2857470.0)},
            "06": {"simbolo_arcos": (), "simbolo_polilinea_bbox": (359010.0, 2856460.0, 360740.0, 2856860.0)},
            "07": {"simbolo_arcos": (), "simbolo_polilinea_bbox": (358760.0, 2859380.0, 360490.0, 2859780.0)},
        },
    },
}
TITULO_LAYER = "012"
CONECTORES_TITULO = {"de", "del", "la", "las", "los", "y", "e"}
ACENTOS_TITULO = {"asuncion": "Asunción", "mexico": "México"}
REEMPLAZOS_TEXTO = {
    "Ð": "Ñ",
    "Ý": "í",
    "¾": "ó",
    "▄": "ü",
    "³": "ü",
    "ß": "á",
    "Ú": "é",
    "■": "ü",
}
REEMPLAZOS_TEXTO_MAYUS = {
    "Ð": "Ñ",
    "Ý": "Í",
    "¾": "Ó",
    "▄": "Ü",
    "³": "Ü",
    "ß": "Á",
    "Ú": "É",
    "■": "Ü",
}
REEMPLAZOS_COLOR = {
    "221": "35",
    "226": "30",
    "241": "15",
    "249": "7",
    "250": "6",
    "251": "5",
    "253": "3",
}


def normalizar_color(color) -> str:
    valor = str(color)
    return REEMPLAZOS_COLOR.get(valor, valor)


def reparar_texto(valor):
    if not isinstance(valor, str):
        return valor
    def reparar_palabra(match):
        palabra = match.group(0)
        tabla = (
            REEMPLAZOS_TEXTO_MAYUS
            if palabra == palabra.upper() and palabra != palabra.lower()
            else REEMPLAZOS_TEXTO
        )
        return "".join(tabla.get(char, char) for char in palabra)

    return re.sub(r"(?:[^\W\d_]|[¾▄³■])+", reparar_palabra, valor, flags=re.UNICODE)


def _cfg_simbolo(cfg: dict, corte) -> dict:
    simbolos = cfg.get("simbolos")
    if simbolos and corte is not None:
        return simbolos.get(str(corte), cfg)
    return cfg


def es_simbolo_arco(layer, cuadro_x, cuadro_y, cfg=None, corte=None) -> bool:
    cfg = _cfg_simbolo(cfg or CIUDADES["AGUASCA"], corte)
    if str(layer) != "012" or cuadro_x is None or cuadro_y is None:
        return False
    return any(
        abs(float(cuadro_x) - cx) < 0.5 and abs(float(cuadro_y) - cy) < 0.5
        for cx, cy in cfg.get("simbolo_arcos", ())
    )


def es_simbolo_polilinea(layer, n_vertices, minx, miny, maxx, maxy, cfg=None, corte=None) -> bool:
    cfg = _cfg_simbolo(cfg or CIUDADES["AGUASCA"], corte)
    bbox = cfg.get("simbolo_polilinea_bbox")
    if str(layer) != "012" or n_vertices != 2 or bbox is None:
        return False
    x0, y0, x1, y1 = bbox
    return minx >= x0 and maxx <= x1 and miny >= y0 and maxy <= y1


def normalizar_busqueda(texto: str) -> str:
    return " ".join(reparar_texto(str(texto or "")).split())


def prioridad_busqueda(layer: str, color, props: dict) -> float:
    base = {"3": 30.0, "5": 25.0, "7": 15.0, "6": 15.0, "35": 10.0}.get(str(color), 12.0)
    try:
        altura = float(props.get("altura") or 0.0)
    except (TypeError, ValueError):
        altura = 0.0
    return round(base + min(max(altura, 0.0), 50.0) * 0.1, 1)


def construir_titulo(
    lineas: list[tuple[float, str]],
    correcciones: dict[str, str] | None = None,
) -> str:
    """Arma el nombre histórico de la ciudad desde los textos de título (capa 012)."""
    partes = []
    for _, texto in sorted(lineas, key=lambda t: -t[0]):
        limpio = re.sub(
            r"\bEN\s+EL\s+AÑO(?:\s+DE)?\s+\d{4}\b",
            " ",
            reparar_texto(texto or ""),
            flags=re.IGNORECASE,
        )
        limpio = re.sub(r"\s+", " ", limpio).strip(" ,.;")
        if limpio:
            partes.append(limpio)
    palabras = []
    for i, palabra in enumerate(" ".join(partes).split()):
        low = palabra.lower()
        if i > 0 and low in CONECTORES_TITULO:
            palabras.append(low)
        else:
            palabras.append(ACENTOS_TITULO.get(low, low.capitalize()))
    titulo = " ".join(palabras)
    if correcciones:
        titulo = correcciones.get(titulo, titulo)
    return titulo


def detectar_crs(con: duckdb.DuckDBPyConnection, parquet_path: Path) -> str:
    filas = con.execute(
        "SELECT value FROM parquet_kv_metadata(?) WHERE key = 'geo'", [str(parquet_path)]
    ).fetchall()
    if not filas or filas[0][0] is None:
        raise ValueError(f"Sin metadata geo/CRS en {parquet_path}")
    raw = filas[0][0]
    if isinstance(raw, memoryview):
        raw = bytes(raw)
    if isinstance(raw, bytes):
        raw = raw.decode("utf-8")
    geo = json.loads(raw)
    crs = geo["columns"]["geometry"]["crs"]
    code = crs.get("id", {}).get("code") or crs.get("base_crs", {}).get("id", {}).get("code")
    if code is None:
        raise ValueError(f"No se pudo leer el CRS de {parquet_path}")
    return f"EPSG:{code}"


def grados(angulo) -> float:
    # Verificado en AGUASCA: rango 0..3600 con maximo exacto 3600 => decimas de grado, no radianes.
    return round(float(angulo or 0) / 10.0, 1)


def redondear_coords(c):
    if isinstance(c[0], (int, float)):
        return [round(float(v), 6) for v in c]
    return [redondear_coords(x) for x in c]


def extender_bounds(coords, b: list[float], tiene: list[bool]) -> None:
    if isinstance(coords[0], (int, float)):
        lon, lat = coords
        if not tiene[0]:
            b[:] = [lon, lat, lon, lat]
            tiene[0] = True
        else:
            b[0] = min(b[0], lon)
            b[1] = min(b[1], lat)
            b[2] = max(b[2], lon)
            b[3] = max(b[3], lat)
        return
    for c in coords:
        extender_bounds(c, b, tiene)


def nueva_stat() -> dict:
    return {"n": 0, "n_pol": 0, "n_line": 0, "n_point": 0, "area_ha": 0.0}


def sumar_stat(stats: dict, layer: str, familia: str, area_ha: float = 0.0) -> None:
    st = stats.setdefault(layer, nueva_stat())
    st["n"] += 1
    if familia == "Polygon":
        st["n_pol"] += 1
        st["area_ha"] += area_ha
    elif familia == "Line":
        st["n_line"] += 1
    else:
        st["n_point"] += 1


def consultar_corte(con: duckdb.DuckDBPyConnection, carpeta: Path, crs: str, cfg: dict) -> tuple[list[dict], dict, list[float], str]:
    def parquet(tabla: str) -> str:
        return (carpeta / f"{tabla}.parquet").as_posix()

    features: list[dict] = []
    stats: dict[str, dict] = {}
    bounds = [0.0, 0.0, 0.0, 0.0]
    tiene_bounds = [False]
    titulo_lineas: list[tuple[float, str]] = []
    geom_expr = f"ST_AsGeoJSON(ST_Transform(geometry, '{crs}', 'EPSG:4326'))"
    capas_validas = {
        str(r[0])
        for r in con.execute(
            "SELECT DISTINCT layer FROM read_parquet(?)", [parquet("capas")]
        ).fetchall()
    }

    def agregar(layer, props, gj, familia, area_ha=0.0):
        if gj is None:
            return
        layer_limpio = str(layer)
        if layer_limpio not in capas_validas:
            return
        geom = json.loads(gj)
        geom["coordinates"] = redondear_coords(geom["coordinates"])
        p = {
            "layer": layer_limpio,
            **{
                k: reparar_texto(v)
                for k, v in props.items()
                if v is not None and v != ""
            },
        }
        features.append({"type": "Feature", "properties": p, "geometry": geom})
        sumar_stat(stats, layer, familia, area_ha)
        extender_bounds(geom["coordinates"], bounds, tiene_bounds)

    # Polígonos (incluye areas para la estadistica)
    filas = con.execute(
        f"""SELECT layer, tabla, num_id, {geom_expr}, ST_Area(geometry) / 10000.0
            FROM read_parquet(?)""",
        [parquet("poligonos")],
    ).fetchall()
    for layer, tabla, num_id, gj, area_ha in filas:
        agregar(layer, {"tabla": tabla, "num_id": num_id}, gj, "Polygon", float(area_ha or 0.0))

    # Polilíneas (se omite el símbolo decorativo del título)
    if (carpeta / "polilineas.parquet").exists():
        filas = con.execute(
            f"""SELECT layer, num_id, n_vertices,
                       ST_XMin(geometry), ST_YMin(geometry), ST_XMax(geometry), ST_YMax(geometry), {geom_expr}
                FROM read_parquet(?)""",
            [parquet("polilineas")],
        ).fetchall()
        for layer, num_id, n_vertices, minx, miny, maxx, maxy, gj in filas:
            if es_simbolo_polilinea(
                layer, n_vertices, minx, miny, maxx, maxy, cfg, carpeta.parent.name
            ):
                continue
            agregar(layer, {"tabla": "P", "num_id": num_id}, gj, "Line")

    # Líneas (en algunas ciudades el símbolo decorativo usa esta tabla en lugar de polilíneas)
    if (carpeta / "lineas.parquet").exists():
        filas = con.execute(
            f"""SELECT layer, ST_NPoints(geometry),
                       ST_XMin(geometry), ST_YMin(geometry), ST_XMax(geometry), ST_YMax(geometry), {geom_expr}
                FROM read_parquet(?)""",
            [parquet("lineas")],
        ).fetchall()
        for layer, n_vertices, minx, miny, maxx, maxy, gj in filas:
            if es_simbolo_polilinea(
                layer, n_vertices, minx, miny, maxx, maxy, cfg, carpeta.parent.name
            ):
                continue
            agregar(layer, {"tabla": "L"}, gj, "Line")

    # Arcos (se omiten los 2 arcos decorativos del título)
    if (carpeta / "arcos.parquet").exists():
        filas = con.execute(
            f"SELECT layer, cuadro_x, cuadro_y, {geom_expr} FROM read_parquet(?)",
            [parquet("arcos")],
        ).fetchall()
        for layer, cuadro_x, cuadro_y, gj in filas:
            if es_simbolo_arco(layer, cuadro_x, cuadro_y, cfg, carpeta.parent.name):
                continue
            agregar(layer, {"tabla": "A"}, gj, "Line")

    # Puntos: rasgos
    if (carpeta / "rasgos.parquet").exists():
        filas = con.execute(
            f"""SELECT layer, clave_r, nombre, concepto, {geom_expr}
                FROM read_parquet(?)""",
            [parquet("rasgos")],
        ).fetchall()
        for layer, clave_r, nombre, concepto, gj in filas:
            etiqueta = nombre or concepto or clave_r
            agregar(layer, {"tabla": "R", "etiqueta": etiqueta}, gj, "Point")

    # Puntos: textos de una línea (angulo en décimas de grado)
    # Los textos del layer 012 son el bloque de título del mapa: se usan para el título del corte y no se dibujan.
    if (carpeta / "textos.parquet").exists():
        filas = con.execute(
            f"""SELECT layer, cadena, altura, angulo, ST_Y(geometry), {geom_expr}
                FROM read_parquet(?)""",
            [parquet("textos")],
        ).fetchall()
        for layer, cadena, altura, angulo, y, gj in filas:
            if str(layer) == TITULO_LAYER:
                titulo_lineas.append(
                    (float(y or 0.0), reparar_texto(cadena or ""))
                )
                continue
            agregar(
                layer,
                {"tabla": "T", "etiqueta": cadena, "angulo": grados(angulo), "altura": altura},
                gj,
                "Point",
            )

    for st in stats.values():
        st["area_ha"] = round(st["area_ha"], 1)
    return (
        features,
        stats,
        bounds,
        construir_titulo(titulo_lineas, cfg.get("correcciones_titulo")),
    )


def main() -> None:
    ap = argparse.ArgumentParser(description="Genera web/public/data JSON desde el export parquet de SIHCA")
    ap.add_argument("--source", type=Path, default=Path(DEFAULT_SOURCE) if DEFAULT_SOURCE else None)
    ap.add_argument("--city", default="AGUASCA")
    ap.add_argument("--out", type=Path, default=None)
    args = ap.parse_args()
    if args.source is None:
        raise SystemExit("Indica --source o define SIHCA_SOURCE con la carpeta EXPORT_GEO")

    cfg = CIUDADES.get(args.city)
    if not cfg:
        raise SystemExit(f"Ciudad no configurada: {args.city}. Disponibles: {', '.join(sorted(CIUDADES))}")

    ciudad_dir = args.source / cfg.get("fuente", args.city)
    if not ciudad_dir.is_dir():
        raise SystemExit(f"No existe la carpeta de ciudad: {ciudad_dir}")

    cortes_dirs = sorted(
        p for p in ciudad_dir.iterdir() if p.is_dir() and re.fullmatch(r"\d{2}", p.name) and (p / "parquet").is_dir()
    )
    if not cortes_dirs:
        raise SystemExit(f"No se encontraron cortes NN/parquet en {ciudad_dir}")

    con = duckdb.connect()
    con.execute("LOAD spatial; SET geometry_always_xy = true;")

    crs = detectar_crs(con, cortes_dirs[0] / "parquet" / "poligonos.parquet")
    if not re.fullmatch(r"EPSG:\d+", crs):
        raise SystemExit(f"CRS inesperado: {crs}")
    for carpeta in cortes_dirs:
        for tabla in ("poligonos", "polilineas", "lineas", "arcos", "rasgos", "textos"):
            ruta = carpeta / "parquet" / f"{tabla}.parquet"
            if ruta.exists():
                crs_tabla = detectar_crs(con, ruta)
                if crs_tabla != crs:
                    raise SystemExit(f"CRS inconsistente en {ruta}: {crs_tabla} != {crs}")

    out_dir: Path = args.out or Path("web/public/data") / args.city

    meta = {
        "ciudad": cfg["nombre"],
        "localidad": args.city,
        "crs_origen": crs,
        "bounds": None,
        "cortes": [],
        "capas": [],
    }
    if cfg.get("slug"):
        meta["slug"] = cfg["slug"]
    if cfg.get("aliases"):
        meta["aliases"] = list(cfg["aliases"])
    busqueda: list[list] = []
    vistos_busqueda: set[tuple[str, str, str]] = set()
    catalogo: dict[str, dict] = {}
    bounds_global = [0.0, 0.0, 0.0, 0.0]
    tiene_global = [False]
    total_features = 0

    staging = crear_staging(out_dir)
    try:
        tmp_dir = staging
        tmp_cortes = tmp_dir / "cortes"
        if tmp_cortes.exists():
            shutil.rmtree(tmp_cortes)
        tmp_cortes.mkdir()

        for carpeta in cortes_dirs:
            corte = carpeta.name
            capas_path = (carpeta / "parquet" / "capas.parquet").as_posix()
            capas_rows = con.execute(
                """SELECT DISTINCT corte, corte_txt, layer, nombre, color, activo, tipo
                   FROM read_parquet(?) ORDER BY layer""",
                [capas_path],
            ).fetchall()
            if not capas_rows:
                raise SystemExit(f"capas.parquet vacío en {carpeta}")
            pares = {(str(r[0]), "" if r[1] is None else str(r[1])) for r in capas_rows}
            if len(pares) != 1:
                raise SystemExit(f"capas.parquet con corte/año ambiguo en {carpeta}: {sorted(pares)}")
            corte_src, anio = next(iter(pares))
            if corte_src != corte:
                raise SystemExit(f"carpeta {corte} no coincide con capas.corte={corte_src}")
            if not anio:
                raise SystemExit(f"corte {corte} sin corte_txt")

            features, stats, bounds, titulo = consultar_corte(con, carpeta / "parquet", crs, cfg)
            total_features += len(features)

            capas_json = [
                {
                    "layer": str(r[2]),
                    "nombre": reparar_texto(r[3]),
                    "color": normalizar_color(r[4]),
                    "activo": bool(r[5]),
                    "tipo": r[6],
                }
                for r in capas_rows
            ]
            colores_capa = {c["layer"]: c["color"] for c in capas_json}
            for f in features:
                geom = f.get("geometry") or {}
                if geom.get("type") != "Point":
                    continue
                coords = geom.get("coordinates")
                if not isinstance(coords, list) or len(coords) < 2:
                    continue
                props = f.get("properties") or {}
                texto = normalizar_busqueda(props.get("etiqueta", ""))
                if not texto:
                    continue
                layer = str(props.get("layer", ""))
                lon, lat = float(coords[0]), float(coords[1])
                if not (-180.0 <= lon <= 180.0 and -90.0 <= lat <= 90.0):
                    continue
                clave = (texto.casefold(), layer, corte)
                if clave in vistos_busqueda:
                    continue
                vistos_busqueda.add(clave)
                busqueda.append([
                    texto,
                    corte,
                    str(anio),
                    layer,
                    round(lon, 6),
                    round(lat, 6),
                    prioridad_busqueda(layer, colores_capa.get(layer), props),
                ])
            for c in capas_json:
                prev = catalogo.get(c["layer"])
                if prev is None:
                    catalogo[c["layer"]] = {"layer": c["layer"], "nombre": c["nombre"], "color": c["color"]}
                else:
                    if prev["nombre"] != c["nombre"]:
                        raise SystemExit(f"Metadatos inconsistentes para layer {c['layer']} en corte {corte}")
                    # El color puede cambiar entre cortes (p. ej. Colonia/Sector en MEXICALI); se conserva el más reciente.
                    prev["color"] = c["color"]

            fc = {"type": "FeatureCollection", "features": features}
            escribir_json_gz(tmp_cortes / f"{corte}.json.gz", fc)

            if not tiene_global[0]:
                bounds_global = bounds[:]
                tiene_global[0] = True
            else:
                bounds_global[0] = min(bounds_global[0], bounds[0])
                bounds_global[1] = min(bounds_global[1], bounds[1])
                bounds_global[2] = max(bounds_global[2], bounds[2])
                bounds_global[3] = max(bounds_global[3], bounds[3])

            meta["cortes"].append({"corte": corte, "anio": str(anio), "titulo": titulo, "capas": capas_json, "stats": stats})
            print(f"corte {corte} ({anio}) «{titulo}»: {len(features)} rasgos, {len(capas_json)} capas")

        meta["capas"] = [catalogo[k] for k in sorted(catalogo)]
        # Leaflet usa [[lat_min, lon_min], [lat_max, lon_max]]
        meta["bounds"] = [
            [round(bounds_global[1], 5), round(bounds_global[0], 5)],
            [round(bounds_global[3], 5), round(bounds_global[2], 5)],
        ]
        for viejo in ("meta.json", "buscar.json"):
            ruta_vieja = tmp_dir / viejo
            if ruta_vieja.exists():
                ruta_vieja.unlink()
        escribir_json_gz(tmp_dir / "meta.json.gz", meta)
        escribir_json_gz(tmp_dir / "buscar.json.gz", busqueda)

        publicar_directorio(staging, out_dir)
    finally:
        if staging.exists():
            shutil.rmtree(staging, ignore_errors=True)

    print(f"Total: {total_features} rasgos, {len(meta['cortes'])} cortes, {len(busqueda)} entradas de búsqueda, bounds={meta['bounds']}")


if __name__ == "__main__":
    main()
