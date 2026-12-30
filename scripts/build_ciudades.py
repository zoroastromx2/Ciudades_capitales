#!/usr/bin/env python3
"""Genera web/public/data/ciudades.json.gz desde las carpetas de ciudad."""
from __future__ import annotations

import argparse
from pathlib import Path

from publicacion import escribir_json_gz, leer_json_gz

# Orden oficial de las entidades ya publicadas; las demás van al final por id.
ORDEN = [
    "AGUASCA", "MEXICALI", "LAPAZ", "CAMPECHE", "SALTILLO",
    "HERMOSIL", "CDMX", "GUADALA", "MONTERRE",
]


def main() -> None:
    ap = argparse.ArgumentParser(description="Genera el índice de ciudades del sitio SIHCA")
    ap.add_argument("--out", type=Path, default=Path("web/public/data"))
    args = ap.parse_args()
    out: Path = args.out
    ciudades = []
    for carpeta in sorted(out.iterdir()):
        meta_path = carpeta / "meta.json.gz"
        if not carpeta.is_dir() or not meta_path.is_file():
            continue
        meta = leer_json_gz(meta_path)
        if meta.get("localidad") != carpeta.name:
            raise SystemExit(
                f"localidad {meta.get('localidad')!r} no coincide con la carpeta {carpeta.name!r}"
            )
        if not isinstance(meta.get("ciudad"), str) or not meta["ciudad"]:
            raise SystemExit(f"ciudad inválida en {meta_path}")
        entrada = {"id": carpeta.name, "nombre": meta["ciudad"]}
        if "slug" in meta:
            if not isinstance(meta["slug"], str) or not meta["slug"]:
                raise SystemExit(f"slug inválido en {meta_path}")
            entrada["slug"] = meta["slug"]
        if "aliases" in meta:
            aliases = meta["aliases"]
            if (
                not isinstance(aliases, list)
                or not aliases
                or any(not isinstance(a, str) or not a for a in aliases)
            ):
                raise SystemExit(f"aliases inválidos en {meta_path}")
            entrada["aliases"] = aliases
        ciudades.append(entrada)
    if not ciudades:
        raise SystemExit(f"No hay carpetas de ciudad con meta.json.gz en {out}")
    ciudades.sort(key=lambda c: (ORDEN.index(c["id"]) if c["id"] in ORDEN else len(ORDEN), c["id"]))
    viejo = out / "ciudades.json"
    if viejo.exists():
        viejo.unlink()
    escribir_json_gz(out / "ciudades.json.gz", ciudades)
    print("ciudades: " + ", ".join(f"{c['id']} ({c['nombre']})" for c in ciudades))


if __name__ == "__main__":
    main()
