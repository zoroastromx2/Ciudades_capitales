# Spec: SIHCA — Crecimiento urbano de Aguascalientes (sitio estático) — V1

> Nota: la V2 (`SPEC-manzanas-3d.md`) reemplazó el frontend Leaflet `site/` por una app Next.js + React + TypeScript + MapLibre + Three.js en `web/` con manzanas 3D y datos JSON en `web/public/data/`. Este documento queda como referencia histórica de la V1; los comandos y rutas de `site/` ya no existen. La V8 (`SPEC-eliminar-bloques-texto.md`) retiró `bloques_texto` del generador y de los datos; cualquier mención a esa tabla aquí es solo histórica.

## Objetivo

Publicar una página web que muestre el crecimiento urbano de Aguascalientes a través de los 9 cortes históricos disponibles (1575 → 1993), sin backend ni servicio de datos vectoriales en el servidor.

- **Usuario:** investigador/urbanista que necesita explorar cómo cambió la ciudad entre cortes.
- **Experiencia principal:** un mapa interactivo con línea de tiempo (9 cortes), reproducción automática y capas conmutables (Manzana, Cuerpos de agua, Río, etc.), con los nombres de capa tomados de `capas.nombre`.
- **Entrega:** carpeta estática `site/` que se puede abrir con doble clic (`file://`) o publicar tal cual en cualquier hosting estático (GitHub Pages, Netlify, IIS, etc.). Todo el dato vectorial viaja al cliente; no hay API ni base de datos.

### Supuestos

1. V1 cubre solo Aguascalientes (`AGUASCA`), cortes `01`–`09` (confirmado: primera etapa). El pipeline queda parametrizado por ciudad para agregar las demás capitales después.
2. V1 no incluye `MG_MR` (Marco Geoestadístico / Marco de Referencia) (confirmado: no por el momento).
3. De los dos formatos equivalentes se lee **parquet** con DuckDB (spatial). El GeoPackage no se usa en el build.
4. El sitio está publicado en GitHub Pages, así que no se exige funcionar sin internet. Los datos históricos y el relieve son archivos locales (`.js`, `.webp`, Leaflet vendorizado), por lo que la vista inicial funciona también con `file://`; el único recurso externo es el Mapa base OSM opcional (apagado por defecto).
5. Se elige **carpeta estática `site/`** (mejor que un único HTML): permite cargar un corte por demanda, es editable y se publica igual en cualquier hosting estático; también abre con doble clic.
6. Los códigos numéricos de `capas.color` son índices de la paleta IRIS original, sin RGB en la exportación; se aprueba la paleta propia agrupada por ese código.
7. Se muestran todos los rasgos de las tablas vectoriales de cada corte; `bloques_texto` se muestra como etiqueta de una línea juntando sus `cadenaN` activos no vacíos.
8. El campo `angulo` de etiquetas está en **décimas de grado** (rango observado 0–3600, máximo exacto 3600; no radianes). Se convierte a grados (`/10`), se normaliza a orientación legible y las etiquetas de calles (`200`) quedan apagadas por defecto (confirmado).

## Datos de entrada (contrato observado)

Fuente (solo lectura): `E:\Disco D\IRIS 4.0\2026\SIHCA\EXPORT_GEO\AGUASCA\{01..09}\parquet\`. CRS de origen: EPSG:32613 (UTM 13N), guardado en la metadata `geo` del parquet.

- `capas.parquet`: catálogo por corte. `corte`, `corte_txt` (año: 1575, 1625, 1750, 1857, 1900, 1927, 1948, 1970, 1993), `layer` (clave, p. ej. `012`), `nombre` (p. ej. `Manzana`), `color`, `activo` (visibilidad inicial), `tipo`.
- `poligonos.parquet`: polígonos con `tabla`, `layer`, `num_id`, `color`.
- `polilineas.parquet`, `lineas.parquet`, `arcos.parquet`: líneas; mismas claves `tabla`/`layer`.
- `rasgos.parquet`: puntos con `layer`, `nombre`, `concepto`, `clave_r`.
- `textos.parquet`: etiquetas de una línea (`cadena`, `altura`, `angulo`; `angulo` en décimas de grado, 0–3600). Los textos del layer `012` son el bloque de título del mapa: su nombre histórico de la ciudad se extrae a `meta.cortes[].titulo` (p. ej. "Villa de la Asunción") y esos textos no se dibujan en el mapa.
- **Símbolo decorativo del título:** en todos los cortes, el layer `012` incluye 2 arcos (`tabla A`, `cuadro_x/y` 771543.65/2429638.62 y 772572.35/2429719.29 en UTM 13N) y 13 polilíneas de 2 vértices dentro de la bbox UTM (771200, 2428200)–(772900, 2429700); se excluyen del mapa y de las estadísticas.
- `bloques_texto.parquet`: etiquetas de hasta 5 líneas (`cadena1..5` activas según `act_tex1..5`), p. ej. `BARRIO DEL ENCINO`. Se ignoran bloques sin texto activo (`MARCAT`).
- `maximos.parquet`: bbox por tabla de la exportación; no se usa en el build (el bbox se recalcula desde las geometrías).

Regla de capa: el tipo de capa se identifica por `layer` y su nombre por `capas.nombre`; `tabla` es solo el contenedor legado (`P`, `C`, `L`, `R`, `T`, `B`, `A`, `U`…). Todos los rasgos con el mismo `layer` pertenecen a la misma capa, aunque vengan de tablas distintas.

## Tech Stack

- **Build:** Python 3.15 + `duckdb` (extensión `spatial`); `scripts/build_context.py` usa `numpy`, `rasterio` y `Pillow` para el relieve (descarga Copernicus DEM GLO-30 con `urllib`). Versiones fijadas en `requirements.txt`; la ruta fuente se pasa por `SIHCA_SOURCE` o `--source`. Las ciudades configuradas viven en `CIUDADES` (`scripts/build_data.py`) y el tile DEM se deriva de los bounds (`build_context.tile_dem`).
- **Web:** HTML + CSS + JavaScript vanilla (sin framework, sin bundler, sin npm).
- **Mapa:** Leaflet 1.9.4 con `preferCanvas: true`, copiado en `site/vendor/leaflet/` (sin CDN en tiempo de ejecución).
- **Datos generados:** `site/data/meta.js` y `site/data/cortes/NN.js` (`window.SIHCA_META` / `window.SIHCA_CORTES`); `site/data/hillshade.js` + `hillshade.webp` (`window.SIHCA_HILLSHADE`).
- **Contexto:** hillshade estático de Copernicus DEM GLO-30 (ESA) recortado al área de Aguascalientes; mapa base claro opcional en línea con tiles estándar de OpenStreetMap (`tile.openstreetmap.org`, atenuados con filtro CSS `grayscale(0.55) brightness(1.06) contrast(0.9)` para look tipo CARTO Positron; atribución © OpenStreetMap contributors). Se probaron y retiraron la capa satelital Esri, CARTO directo (hoy exige API key) y la capa local de actualidad OSM.
- **Coordenadas:** transformadas a EPSG:4326 y redondeadas a 6 decimales (~0.11 m).

## Comandos

```powershell
# Instalar dependencias fijadas
python -m pip install -r requirements.txt

# Ruta del export (no está hardcodeada en el repo)
$env:SIHCA_SOURCE = "E:\Disco D\IRIS 4.0\2026\SIHCA\EXPORT_GEO"

# Generar datos estáticos desde la fuente
python scripts\build_data.py --city AGUASCA --out site\data

# Generar fondo de relieve (Copernicus GLO-30)
python scripts\build_context.py --out site\data --cache "%TEMP%\sihca_contexto"

# Pruebas (incluye prueba de navegador si hay Chrome y websocket-client)
python -m unittest discover -s tests -v

# Servir localmente (opcional; también se abre site\index.html directo)
python -m http.server 8000 --directory site
```

## Estructura del proyecto

```text
README.md              # inicio rápido, configuración y comandos
requirements.txt       # dependencias fijadas
SPEC.md
scripts/
  build_data.py        # parquet -> site/data/*.js (DuckDB spatial)
  build_context.py     # Copernicus GLO-30 -> hillshade.webp + hillshade.js
site/
  index.html           # página estática
  app.js               # Leaflet + línea de tiempo + capas + contexto
  style.css
  vendor/leaflet/      # Leaflet 1.9.4 local (js, css, images)
  data/                # generado por build_data.py y build_context.py
    meta.js            # ciudad, cortes/años/títulos, catálogo de capas, bbox, stats
    cortes/01.js … 09.js
    hillshade.js/.webp # relieve Copernicus
tests/
  test_data.py         # unittest de integridad y fidelidad vs fuente
  test_browser.py      # smoke test real en Chrome headless vía CDP
```

## Comportamiento de la página

- **Mapa:** encuadre fijo a la unión de todos los cortes para que el crecimiento sea comparable; control de escala; render en canvas. El bloque de título y el símbolo decorativo originales ya no se dibujan en el mapa.
- **Contexto:** sección "Contexto" con dos casillas: **Relieve** (encendida por defecto; `L.imageOverlay` del hillshade local, pane inferior, cubre el encuadre completo) y **Mapa base** (apagada por defecto; `L.tileLayer` de OSM con filtro claro, pane sobre el relieve). Relieve y Mapa base son mutuamente excluyentes (al activar uno se desactiva el otro y siempre queda uno visible). Atribución visible: Copernicus GLO-30 (ESA) y © OpenStreetMap contributors.
- **Título del corte:** el encabezado del panel muestra el título histórico del corte tomado de `meta.cortes[].titulo` ("Villa de la Asunción" en 1575, "Villa de Nuestra Señora de la Asunción de las Aguascalientes" en 1625, "Villa de Aguascalientes" en 1750, "Ciudad de Aguascalientes" de 1857 a 1993), con el año como dato aparte.
- **Línea de tiempo:** slider 0..8, botones anterior/siguiente, botón reproducir/pausar (1.2 s por corte), año visible en grande. El año se toma de `corte_txt`, no se escribe a mano.
- **Cortes:** un solo corte visible a la vez. Al cambiar de corte se carga `cortes/NN.js` si no estaba cargado y se reemplazan las capas (sin acumular).
- **Panel de capas:** lista de capas presentes en el corte actual con su `nombre` de `capas` y conteo de rasgos; casillas con visibilidad inicial = `activo` de `capas` (solo Manzana viene activa; el resto apagado). La selección se conserva al cambiar de corte.
- **Estilos:** función `PALETA` en `app.js` indexada por `capas.color`: `7` trama urbana (manzana relleno suave, calles/líneas grises), `5` hidrografía azul, `3` equipamiento/edificaciones acento oscuro, `6` barrios, `35` ferrocarril. Polígonos debajo, líneas encima, puntos/etiquetas arriba.
- **Etiquetas:** `textos`, `bloques_texto` y `rasgos` se dibujan como etiquetas/marcadores simples cuando su capa está encendida, con evasión de colisiones greedy: se prioriza mayor `altura` y luego capas de equipamiento/hidrografía/barrio sobre calles, se comparan rectángulos orientados (SAT) con una rejilla espacial y se ocultan las que se traslapan (los renglones del título con `altura` ≥ 20 quedan exentos entre sí); se recalcula al cambiar de zoom, capa o tamaño del mapa. Se rotan con `angulo / 10` grados normalizado para que el texto no quede de cabeza. El punto de inserción es la esquina inferior izquierda del texto y queda fijo al punto geográfico (la rotación y el cambio de tamaño ocurren alrededor de esa esquina). El tamaño máximo en pantalla sale de `altura` (los títulos con `altura` 40 se topan a 18 px): al acercar el texto mantiene ese tamaño fijo (no crece más) y al alejar se encoge con el mapa (`altura × 2^(zoom - zoomRef)` solo cuando `zoom < zoomRef`), sin mínimo; si baja de 0.5 px la etiqueta se oculta. `Calle` (layer `200`) queda apagada por defecto.
- **Info al usuario:** tooltip al pasar sobre un rasgo con `nombre` de capa y etiqueta si existe; línea de estadísticas con conteo y superficie (ha) de la capa Manzana del corte actual.
- **Accesibilidad:** controles nativos (`input[type=range]`, `button`, `input[type=checkbox]`), foco visible, texto con contraste suficiente, nombres visibles además del color.
- **Errores:** si un archivo de corte falta o falla, mostrar mensaje visible y conservar el corte anterior; nada de pantalla en blanco.

## Code Style

Python: 4 espacios, SQL explícito y legible, sin clases innecesarias. JS: 2 espacios, funciones pequeñas, nombres de campos de origen intactos.

```python
con.execute("LOAD spatial; SET geometry_always_xy = true;")
sql = """
SELECT layer, num_id,
       ST_AsGeoJSON(ST_Transform(geometry, 'EPSG:32613', 'EPSG:4326')) AS geojson
FROM read_parquet(?)
"""
con.execute(sql, ["ruta/al/poligonos.parquet"]).fetchall()
```

```js
var capa = estado.capasPorLayer.get(feature.properties.layer);
if (!capa || !estado.visibles.has(capa.layer)) return;
```

## Estrategia de pruebas

- `tests/test_data.py` (unittest + stdlib; `duckdb`/`rasterio`/`Pillow` solo si están instalados y `SIHCA_SOURCE` apunta al export) compara fuente vs `site/data/`:
  - 9 cortes, años y títulos esperados; `MG_MR` no incluido.
  - Conteos por corte/layer/familia (polígonos, polilíneas, líneas, arcos, rasgos, textos, bloques con texto) iguales a la fuente, descontando símbolo decorativo y textos de título.
  - Coordenadas de una muestra de polígonos iguales a la transformación independiente desde el parquet fuente; bounds WGS84 válidos; peso total < 8 MB.
  - Configuración de ciudad y derivación del tile DEM (`CIUDADES`, `tile_dem`); recursos locales y estado inicial de los fondos (Relieve encendido, Mapa base apagado, sin Actualidad).
- `tests/test_browser.py` (Chrome headless + CDP + `websocket-client`; se omite si no hay Chrome) abre `site/index.html` y verifica: carga inicial 1575, cambio a 1993, encendido de `Calle`, colisión de etiquetas, tamaño fijo al acercar y reducción al alejar, respaldo del Mapa base cuando los tiles fallan (se bloquean las URLs OSM), reproducción/pausa y ausencia de errores JS.
- En GitHub Actions (`.github/workflows/pages.yml`, acciones fijadas por SHA) se ejecutan `py_compile` y `unittest` antes de publicar; en Ubuntu las pruebas que requieren dependencias de build o `SIHCA_SOURCE` se omiten, pero la de navegador corre si hay Chrome.

## Boundaries

- **Always:** leer la fuente en modo solo lectura; regenerar `site/data/` con el script; nombres y años desde `capas`; UI en español; correr tests antes de cerrar cambios.
- **Ask first:** agregar dependencias (npm, otra librería de mapa, CDN), incluir más ciudades o `MG_MR`, cambiar el formato de datos generado, agregar gráficas.
- **Never:** copiar/modificar el export original dentro del repo; requerir backend o base de datos; usar fuentes externas sin su atribución; renombrar códigos de capa o descartar rasgos en silencio.

## Criterios de éxito

1. `site/index.html` abre con doble clic (`file://`) y en GitHub Pages, sin errores de consola; los datos están locales y solo el Mapa base (OSM) se descarga en línea.
2. La línea de tiempo muestra los 9 cortes con años 1575, 1625, 1750, 1857, 1900, 1927, 1948, 1970, 1993 derivados de la fuente.
3. No se pierde ningún rasgo cartográfico: los conteos por corte y capa coinciden con los parquet de origen descontando solo el símbolo decorativo (15 rasgos por corte) y los textos del título (2–3 por corte), que pasan a la interfaz.
4. Cada capa se identifica por `layer` y muestra el `nombre` de `capas` (Manzana, Cuerpos de agua, Río, etc.); activarlas/desactivarlas funciona en todos los cortes.
5. La Manzana se ve por defecto y el cambio 1575 → 1993 muestra el crecimiento (19 → 4,933 polígonos de layer `012`, incluidos 23 círculos de la tabla `C`; 4.4 → 3,698.9 ha).
6. Reproducir recorre los cortes automáticamente; slider, anterior/siguiente y teclado funcionan.
7. El fondo de relieve se muestra por defecto; Relieve y Mapa base se pueden alternar sin errores y el sitio completo pesa < 8 MB y se publica en GitHub Pages.

## Out of Scope (Deferred)

- Las otras 31 capitales y selector de ciudad — V2 (el build ya acepta `--city`).
- `MG_MR`: límite municipal, AGEB y capas históricas A–I (Marco de Referencia) — V2.
- Satélite/ortofotos en línea (Esri, INEGI) y marco geoestadístico INEGI vigente — V2; el satélite Esri se probó y se retiró por contraste y desalineación visual con los cortes históricos.
- Gráficas de evolución, comparación entre ciudades, búsqueda y exportar/descargar — V2.
- Tiles vectoriales (PMTiles) o simplificación de geometrías — solo si crece el volumen o el rendimiento móvil lo exige.
- Edición de datos, cargas de archivos, cuentas de usuario y cualquier backend.

## Open Questions

Ninguna pendiente. Respuestas de la revisión: solo Aguascalientes en esta etapa; sin `MG_MR`; carpeta estática `site/`; paleta propuesta aprobada; etiquetas de calles apagadas por defecto. El ángulo se verificó en los datos como décimas de grado (0–3600), no radianes.
