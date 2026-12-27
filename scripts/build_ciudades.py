#!/usr/bin/env python3
"""Genera web/public/data/ciudades.json desde las carpetas de ciudad."""
from __future__ import annotations

import argparse
import json
from pathlib import Path

# Orden oficial de las entidades ya publicadas; las demás van al final por id.
ORDEN = ["AGUASCA", "MEXICALI", "LAPAZ", "CAMPECHE", "SALTILLO", "HERMOSIL"]


def main() -> None:
    ap = argparse.ArgumentParser(description="Genera el índice de ciudades del sitio SIHCA")
    ap.add_argument("--out", type=Path, default=Path("web/public/data"))
    args = ap.parse_args()
    out: Path = args.out
    ciudades = []
    for carpeta in sorted(out.iterdir()):
        meta_path = carpeta / "meta.json"
        if not carpeta.is_dir() or not meta_path.is_file():
            continue
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        if meta.get("localidad") != carpeta.name:
            raise SystemExit(
                f"localidad {meta.get('localidad')!r} no coincide con la carpeta {carpeta.name!r}"
            )
        if not isinstance(meta.get("ciudad"), str) or not meta["ciudad"]:
            raise SystemExit(f"ciudad inválida en {meta_path}")
        ciudades.append({"id": carpeta.name, "nombre": meta["ciudad"]})
    if not ciudades:
        raise SystemExit(f"No hay carpetas de ciudad con meta.json en {out}")
    ciudades.sort(key=lambda c: (ORDEN.index(c["id"]) if c["id"] in ORDEN else len(ORDEN), c["id"]))
    tmp = out / "ciudades.json.part"
    tmp.write_text(
        json.dumps(ciudades, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    tmp.replace(out / "ciudades.json")
    print("ciudades: " + ", ".join(f"{c['id']} ({c['nombre']})" for c in ciudades))


if __name__ == "__main__":
    main()
