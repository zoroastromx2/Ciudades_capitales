#!/usr/bin/env python3
"""Publica un directorio de datos completo con reemplazo al final."""
from __future__ import annotations

import os
import shutil
import tempfile
from pathlib import Path


def _base_staging(out_dir: Path) -> Path:
    base = out_dir.parent
    if base.name == "public":
        base = base.parent
    base.mkdir(parents=True, exist_ok=True)
    return base


def crear_staging(out_dir: Path) -> Path:
    """Crea una copia de trabajo fuera de public/ para editar sin tocar el sitio."""
    out_dir = out_dir.resolve()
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
