# SIHCA — Manzanas 3D de ciudades capitales

Sitio web estático (Next.js + React + TypeScript + MapLibre GL JS + Three.js) que muestra los cortes históricos de Aguascalientes (9 cortes, 1575–1993), Mexicali (6 cortes, 1902–1993), La Paz (8 cortes, 1886–1993), Campeche (7 cortes, 1658–1993), Saltillo (8 cortes, 1835–1993), Hermosillo (8 cortes, 1748–1993), Ciudad de México (13 cortes, 1519–1993), Guadalajara (9 cortes, 1595–1993) y Monterrey (7 cortes, 1765–1993), con un menú para cambiar de ciudad y URL compartible con ciudad, año, vista y capas (`?ciudad=<slug>&anio=<año>&vista=2d|3d&capas=<capas>`) y botón para copiar el enlace. Los nombres de ciudad del menú son los de sus capitales; los slugs antiguos por estado (`baja-california`, `baja-california-sur`, `coahuila`, `sonora`) siguen funcionando como alias. Los datos JSON se sirven precomprimidos como `.json.gz` y se descomprimen en el navegador con `DecompressionStream`. Cada corte dibuja las manzanas (`layer 012`) como **edificios simulados proceduralmente** con estilos y alturas crecientes por época, fachadas con ventanas procedurales, sombras solares, bruma suave y exageración 0–0.5× (inicio 0.10×), las demás capas históricas con panel flotante desplegable desde un icono en el mapa y etiquetas (calles con su ángulo y giro del mapa; hidrografía y ferrocarril horizontales; rasgos y puntos de equipamiento como insignias oscuras con punto de anclaje; en 3D las etiquetas se ocultan si su caja de texto queda sobre edificios, elevaciones del terreno o el horizonte/sin terreno), terreno 3D de montañas derivado del DEM Copernicus GLO-30 (malla 257×257) con exageración del relieve ajustable en 5 niveles (0×–2×) y mapa base OSM opcional. Incluye buscador de etiquetas históricas de la ciudad activa, ficha flotante al hacer clic en un edificio simulado, gráfica de crecimiento histórico, comparación entre cortes con huella fantasma y vista dividida, recorrido guiado 3D, exportación PNG, tema claro/oscuro persistente, atajos de teclado, diálogo de fuentes y créditos y un manifest PWA instalable (sin service worker ni modo offline). Los edificios simulados son ilustrativos: no representan construcciones históricas reales. El pipeline excluye la tabla `bloques_texto`. Cuando el relieve está activo, las capas vectoriales, etiquetas y edificios siguen el contorno de altura del terreno. Se publica en GitHub Pages: https://zoroastromx2.github.io/Ciudades_capitales/

Las especificaciones están en [`SPEC-manzanas-3d.md`](SPEC-manzanas-3d.md), el delta V3 en [`SPEC-exageracion-hillshade.md`](SPEC-exageracion-hillshade.md), el delta V4 en [`SPEC-capas-drapeadas.md`](SPEC-capas-drapeadas.md), el delta V5 de ciudades en [`SPEC-ciudades.md`](SPEC-ciudades.md), el delta V6 de edificios simulados y relieve en [`SPEC-edificios-3d.md`](SPEC-edificios-3d.md), el delta V6.2 de ideas de Tiltshift en [`SPEC-tiltshift-ideas.md`](SPEC-tiltshift-ideas.md) y el delta V7 de búsqueda, ficha, fuentes y PWA en [`SPEC-radar-normativo.md`](SPEC-radar-normativo.md) y el delta V8 de retiro de `bloques_texto` en [`SPEC-eliminar-bloques-texto.md`](SPEC-eliminar-bloques-texto.md) y el delta V9 de capas desde un icono en el mapa en [`SPEC-capas-icono-mapa.md`](SPEC-capas-icono-mapa.md) y el delta V10 de etiquetas horizontales en [`SPEC-calles-horizontales.md`](SPEC-calles-horizontales.md) y el delta V11 de etiquetas de vialidad con ángulo y giro del mapa en [`SPEC-calles-angulo-mapa.md`](SPEC-calles-angulo-mapa.md) y el delta V12 de etiquetas ocultas por edificios/terreno en 3D en [`SPEC-etiquetas-sobre-terreno.md`](SPEC-etiquetas-sobre-terreno.md) y el delta V13 de oclusión de la caja completa de texto en [`SPEC-etiquetas-caja-completa.md`](SPEC-etiquetas-caja-completa.md) el delta V14 de Sonora y URLs por ciudad en [`SPEC-sonora26-url-ciudad.md`](SPEC-sonora26-url-ciudad.md), el delta V15 de insignias para rasgos/equipamiento en [`SPEC-etiquetas-rasgos-badge.md`](SPEC-etiquetas-rasgos-badge.md), el delta de agua animada en [`SPEC-agua-animada.md`](SPEC-agua-animada.md) y el delta V16 de Ciudad de México / CDMX en [`SPEC-ciudad-de-mexico.md`](SPEC-ciudad-de-mexico.md) y el delta V17 de Guadalajara/Monterrey y nombres de capitales en [`SPEC-guadalajara-monterrey.md`](SPEC-guadalajara-monterrey.md); el comportamiento histórico de la V1 en Leaflet se conserva como referencia en [`SPEC.md`](SPEC.md).

Créditos: las sombras estabilizadas y las fachadas procedurales adaptan ideas de [Tiltshift](https://github.com/tiltshift-maps/tiltshift) (MIT); el aviso completo está en [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

## Requisitos

- Node.js 22+ y npm (para `web/`).
- Python 3.15 + dependencias de [`scripts/requirements.txt`](scripts/requirements.txt) (solo para regenerar datos y correr pruebas de datos).
- Datos fuente (solo lectura, fuera del repo): carpeta `EXPORT_GEO` con las subcarpetas `AGUASCA`, `MEXICALI`, `LAPAZ`, `CAMPECHE`, `SALTILLO`, `HERMOSIL`, `Distrito` (se publica como `CDMX`), `GUADALA` y `MONTERRE` (cada una con `NN/parquet/`).
- Navegadores modernos con `DecompressionStream` para leer los datos `.json.gz` (Chrome/Edge 80+, Firefox 113+, Safari 16.4+).
- Para pruebas de navegador: Chrome o Edge instalado (en local se omiten si falta; en CI son obligatorias).

## Configuración

La ruta de los datos fuente no está en el repo; usa `SIHCA_SOURCE` o `--source`:

```powershell
$env:SIHCA_SOURCE = "E:\Disco D\IRIS 4.0\2026\SIHCA\EXPORT_GEO"
```

La ruta pública del sitio se configura al construir con `NEXT_PUBLIC_BASE_PATH` (en GitHub Pages: `/Ciudades_capitales`; local: vacío). Por defecto el build es un export estático (`output: "export"`); `NEXT_OUTPUT=standalone` genera salida standalone para servir con Node (`node .next/standalone/server.js`), no para GitHub Pages.

## Comandos

```powershell
# Dependencias Python (datos/pruebas)
python -m pip install -r scripts\requirements.txt

# Generar datos JSON comprimidos (.json.gz) por ciudad en web\public\data\<LOCALIDAD> (escritura atómica)
python scripts\build_data.py --city AGUASCA
python scripts\build_data.py --city MEXICALI
python scripts\build_data.py --city LAPAZ
python scripts\build_data.py --city CAMPECHE
python scripts\build_data.py --city SALTILLO
python scripts\build_data.py --city HERMOSIL
python scripts\build_data.py --city CDMX   # lee EXPORT_GEO\Distrito, 13 cortes
python scripts\build_data.py --city GUADALA
python scripts\build_data.py --city MONTERRE

# Generar variantes de relieve (hillshade*.webp) y terreno 3D (terreno.json.gz) por ciudad
# (si los bounds cruzan un meridiano/paralelo, build_context arma el mosaico de tiles Copernicus)
python scripts\build_context.py --out web\public\data\AGUASCA --cache "%TEMP%\sihca_contexto"
python scripts\build_context.py --out web\public\data\MEXICALI --cache "%TEMP%\sihca_contexto"
python scripts\build_context.py --out web\public\data\LAPAZ --cache "%TEMP%\sihca_contexto"
python scripts\build_context.py --out web\public\data\CAMPECHE --cache "%TEMP%\sihca_contexto"
python scripts\build_context.py --out web\public\data\SALTILLO --cache "%TEMP%\sihca_contexto"
python scripts\build_context.py --out web\public\data\HERMOSIL --cache "%TEMP%\sihca_contexto"
# CDMX usa mosaico N19_W100 + N19_W099; calidad WebP 65 para mantener el presupuesto de peso
python scripts\build_context.py --out web\public\data\CDMX --cache "%TEMP%\sihca_contexto" --calidad-webp 65
python scripts\build_context.py --out web\public\data\GUADALA --cache "%TEMP%\sihca_contexto" --calidad-webp 65
python scripts\build_context.py --out web\public\data\MONTERRE --cache "%TEMP%\sihca_contexto" --calidad-webp 65

# Actualizar el índice del menú de ciudades (web\public\data\ciudades.json.gz)
python scripts\build_ciudades.py --out web\public\data

# Frontend
cd web
npm ci                 # también copia el worker de MapLibre a public/
npm run dev            # desarrollo en http://localhost:3000
npm run build          # export estático -> web\out (también genera tipos)
npm run typecheck
npm run lint
npm test               # Vitest de lógica pura TS

# Desde la raíz, con web\out ya construido (lo requiere la prueba de navegador)
cd ..
python -m unittest discover -s tests -v
```

Para construir la versión de GitHub Pages:

```powershell
$env:NEXT_PUBLIC_BASE_PATH = "/Ciudades_capitales"
cd web; npm run build
```

## Despliegue

Cada push a `main` ejecuta `.github/workflows/pages.yml`: instala `web`, construye una sola vez con `NEXT_PUBLIC_BASE_PATH=/Ciudades_capitales`, corre typecheck/lint/Vitest, ejecuta las pruebas Python (incluida la de navegador sobre `web/out` servido bajo ese prefijo) y publica `web/out` en GitHub Pages. Las acciones están fijadas por SHA.

## Estructura

```text
scripts/build_data.py        parquet -> web/public/data/<LOCALIDAD>/{meta,buscar,cortes/NN}.json.gz
scripts/build_context.py     Copernicus DEM GLO-30 -> web/public/data/<LOCALIDAD>/hillshade*.webp y {hillshade,terreno}.json.gz
scripts/build_ciudades.py    índice web/public/data/ciudades.json.gz para el menú de ciudades
scripts/publicacion.py       publicación atómica y escritura/lectura JSON gzip determinista
web/                         app Next.js (App Router, export estático)
  app/, components/, lib/    UI, mapa MapLibre + capa Three.js (terreno, edificios simulados, capas vectoriales), comparación/vista dividida, recorrido, gráfica, tema, exportación PNG y lógica pura
  app/manifest.ts            manifest PWA (iconos en public/iconos y app/icon.png)
  public/data/               datos generados incluidos en el repo (ciudades.json.gz y una carpeta por localidad con .json.gz)
  scripts/copiar-worker.mjs  copia el worker de MapLibre a public/ (postinstall)
tests/test_data.py           integridad y fidelidad de datos generados (incluye buscar.json)
tests/test_browser.py        prueba de humo en Chrome headless (CDP), incluida búsqueda/ficha/fuentes/PWA y funciones nuevas
SPEC-manzanas-3d.md          especificación V2 (manzanas 3D)
SPEC-exageracion-hillshade.md delta V3 (exageración 3D, relieve y terreno)
SPEC-capas-drapeadas.md      delta V4 (capas vectoriales, etiquetas y drapeado)
SPEC-ciudades.md             delta V5 (menú de ciudades y datos por localidad)
SPEC-edificios-3d.md         delta V6 (edificios simulados por época y relieve 257×257)
SPEC-tiltshift-ideas.md      delta V6.2 (sombras estabilizadas y fachadas procedurales)
SPEC-radar-normativo.md      delta V7 (buscador histórico, ficha flotante, fuentes y PWA)
SPEC-eliminar-bloques-texto.md delta V8 (retiro de la tabla bloques_texto)
SPEC-capas-icono-mapa.md     delta V9 (panel de capas desde icono en el mapa)
SPEC-calles-horizontales.md  delta V10 (etiquetas de hidrografía y ferrocarril horizontales)
SPEC-calles-angulo-mapa.md   delta V11 (etiquetas de vialidad con ángulo y giro del mapa)
SPEC-etiquetas-sobre-terreno.md delta V12 (etiquetas ocultas por edificios/terreno en 3D)
SPEC-etiquetas-caja-completa.md delta V13 (oclusión de la caja completa de texto en 3D)
SPEC-sonora26-url-ciudad.md  delta V14 (Sonora/Hermosillo y URL compartible por ciudad)
SPEC-etiquetas-rasgos-badge.md delta V15 (insignias de rasgos y equipamiento)
SPEC-ciudad-de-mexico.md     delta V16 (Ciudad de México/CDMX, 13 cortes y datos .json.gz)
SPEC-guadalajara-monterrey.md delta V17 (Guadalajara, Monterrey y nombres de capitales)
SPEC-agua-animada.md         animación de agua en ríos y cuerpos de agua
SPEC.md                      especificación histórica V1
scripts/requirements.txt     dependencias Python fijadas
```
