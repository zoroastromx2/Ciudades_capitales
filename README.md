# SIHCA — Crecimiento urbano de Aguascalientes

Sitio estático (HTML + Leaflet) que muestra los 9 cortes históricos de Aguascalientes (1575–1993) con un fondo de relieve Copernicus y un mapa base OSM opcional. Se publica en GitHub Pages: https://zoroastromx2.github.io/Ciudades_capitales/

La especificación completa está en [`SPEC.md`](SPEC.md).

## Requisitos

- Python 3.15 (probado en Windows; los comandos usan `python`).
- Dependencias fijadas en [`requirements.txt`](requirements.txt):

```powershell
python -m pip install -r requirements.txt
```

- Datos fuente (solo lectura, fuera del repo): carpeta `EXPORT_GEO` con `AGUASCA/01..09/parquet/`.
- Para pruebas de navegador: Chrome o Edge instalado (si falta, esa prueba se omite).

## Configuración

La ruta de los datos fuente no se escribe en el repo; usa la variable `SIHCA_SOURCE` o el argumento `--source`:

```powershell
$env:SIHCA_SOURCE = "E:\Disco D\IRIS 4.0\2026\SIHCA\EXPORT_GEO"
```

Las ciudades configuradas viven en `CIUDADES` dentro de `scripts/build_data.py` (por ahora solo `AGUASCA`).

## Comandos

```powershell
# Generar datos históricos -> site\data (escritura atómica)
python scripts\build_data.py --city AGUASCA --out site\data

# Generar hillshade local -> site\data\hillshade.webp y hillshade.js
python scripts\build_context.py --out site\data --cache "%TEMP%\sihca_contexto"

# Pruebas (las de fuente se omiten si no defines SIHCA_SOURCE)
python -m unittest discover -s tests -v

# Servir localmente (también se puede abrir site\index.html directo)
python -m http.server 8000 --directory site
```

## Despliegue

Cada push a `main` ejecuta `.github/workflows/pages.yml`: valida sintaxis, corre las pruebas y publica la carpeta `site/` en GitHub Pages. Las acciones están fijadas por commit SHA.

## Estructura

```text
scripts/build_data.py      parquet -> site/data/meta.js y cortes/NN.js
scripts/build_context.py   Copernicus DEM GLO-30 -> site/data/hillshade.webp/.js
site/                      sitio estático listo para publicar (datos generados incluidos)
tests/test_data.py         integridad y fidelidad de datos generados
tests/test_browser.py      prueba de humo en Chrome headless (CDP)
SPEC.md                    especificación funcional y técnica
requirements.txt           dependencias fijadas
```
