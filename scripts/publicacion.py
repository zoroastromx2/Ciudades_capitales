#!/usr/bin/env python3
"""Publica un directorio de datos completo con reemplazo al final."""
from __future__ import annotations

import gzip
import json
import os
import shutil
import tempfile
from pathlib import Path


def escribir_json_gz(ruta: Path, payload: object) -> None:
    """Escribe JSON determinista comprimido con gzip (sin fecha en la cabecera)."""
    ruta = Path(ruta)
    ruta.parent.mkdir(parents=True, exist_ok=True)
    datos = (json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    comprimido = gzip.compress(datos, compresslevel=9, mtime=0)
    tmp = ruta.with_name(ruta.name + ".part")
    tmp.write_bytes(comprimido)
    tmp.replace(ruta)


def leer_json_gz(ruta: Path) -> object:
    return json.loads(gzip.decompress(Path(ruta).read_bytes()).decode("utf-8"))


def _base_staging(out_dir: Path) -> Path:
    """Directorio temporal fuera de todo ancestro llamado public."""
    base = out_dir.parent
    padre = base
    while padre.name != "public" and padre != padre.parent:
        padre = padre.parent
    if padre.name == "public":
        base = padre.parent
    base.mkdir(parents=True, exist_ok=True)
    return base


def recuperar_backup(out_dir: Path) -> Path | None:
    """Si un proceso anterior dejó out_dir ausente y un backup, lo restaura."""
    out_dir = out_dir.resolve()
    base = _base_staging(out_dir)
    if out_dir.exists():
        return None
    backups = sorted(base.glob(f".{out_dir.name}-old-*"), key=lambda p: p.stat().st_mtime, reverse=True)
    if not backups:
        return None
    out_dir.parent.mkdir(parents=True, exist_ok=True)
    os.replace(backups[0], out_dir)
    for sobrante in base.glob(f".{out_dir.name}-old-*"):
        if sobrante.exists():
            shutil.rmtree(sobrante, ignore_errors=True)
    return out_dir


def crear_staging(out_dir: Path) -> Path:
    """Crea una copia de trabajo fuera de public/ para editar sin tocar el sitio."""
    out_dir = out_dir.resolve()
    recuperar_backup(out_dir)
    base = _base_staging(out_dir)
    staging = Path(tempfile.mkdtemp(prefix=f".{out_dir.name}-build-", dir=base))
    if out_dir.exists():
        shutil.copytree(out_dir, staging, dirs_exist_ok=True)
    return staging


def publicar_directorio(staging: Path, out_dir: Path) -> None:
    """Reemplaza out_dir por staging; si falla, deja out_dir como estaba."""
    out_dir = out_dir.resolve()
    staging = staging.resolve()
    base = _base_staging(out_dir)
    backup = base / f".{out_dir.name}-old-{os.getpid()}"
    if backup.exists():
        shutil.rmtree(backup)
    movido = False
    try:
        if out_dir.exists():
            os.replace(out_dir, backup)
            movido = True
        os.replace(staging, out_dir)
    except BaseException:
        if movido and not out_dir.exists():
            os.replace(backup, out_dir)
        raise
    else:
        if backup.exists():
            shutil.rmtree(backup)
