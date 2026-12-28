# Spec Delta: Ciudad de México / CDMX (13 cortes, datos `.json.gz`) — V16

Status: implemented

## Objetivo

Agregar **Ciudad de México** como séptima ciudad del SIHCA con **los 13 cortes `01`–`13` (1519–1993)** de la carpeta fuente `Distrito`, con todas las funciones V1–V15: manzanas/edificios simulados, capas y etiquetas, agua animada, relieve/terreno, búsqueda, ficha, fuentes, gráfica, comparación/vista dividida, recorrido, exportación PNG, tema, atajos, URL compartible y PWA.

La ciudad usa id interno y carpeta de datos **`CDMX`**, nombre visible **`Ciudad de México`** y slug canónico **`cdmx`**; se agrega al final del menú sin alterar el orden ni las URLs de las seis ciudades existentes. La carpeta fuente sigue siendo `EXPORT_GEO/Distrito`.

Para que los 13 cortes no inflen el repo, el CI ni el instalador, **todos los JSON de datos se almacenan y sirven precomprimidos como `.json.gz`** (compresión sin pérdida) y el frontend los descomprime en el navegador.

## Fuente, cortes y correcciones de datos

- Fuente: `EXPORT_GEO/Distrito/01..13/parquet/`; CRS de origen: `EPSG:32614`.
- El generador debe permitir que el id de salida (`CDMX`) difiera de la carpeta fuente (`Distrito`) mediante configuración (`fuente: "Distrito"`), y publicar los 13 cortes `NN` disponibles.
- Años, títulos mostrados y conteos esperados tras exclusiones:

| Corte | Año | Título mostrado | Capas | Features | Símbolo excluido |
|---|---|---|---|---|---|
| 01 | 1519 | La Ciudad de México Tenochtitlan | 18 | 12,473 | 15 |
| 02 | 1524 | La Ciudad de Temistitan | 19 | 676 | 15 |
| 03 | 1555 | La Muy Noble Insigne Muy Leal e Imperial Ciudad de México | 28 | 1,321 | 15 |
| 04 | 1628 | La Muy Noble Insigne Muy Leal e Imperial Ciudad de México | 29 | 1,493 | 15 |
| 05 | 1753 | La Muy Noble Insigne Muy Leal e Imperial Ciudad de México | 35 | 1,436 | 15 |
| 06 | 1793 | La Muy Noble Insigne Muy Leal e Imperial Ciudad de México | 40 | 1,915 | 15 |
| 07 | 1853 | La Ciudad de México | 45 | 1,980 | 15 |
| 08 | 1867 | La Ciudad de México | 49 | 2,272 | 15 |
| 09 | 1880 | La Ciudad de México | 49 | 2,593 | 15 |
| 10 | 1910 | La Ciudad de México | 51 | 5,259 | 15 |
| 11 | 1942 | La Ciudad de México | 65 | 14,159 | 14 |
| 12 | 1971 | La Ciudad de México | 81 | 42,284 | 0 |
| 13 | 1993 | La Ciudad de México | 106 | 100,811 | 0 |

  - Total: **188,672 features**, **33,853 entradas de búsqueda** y 13 cortes; el catálogo global `meta.capas` tiene 136 capas.
  - El corte 13 trae 3,101 features en capas que no existen en `capas.parquet` (`' 10'`: 1 polígono, 2 arcos y 3,079 textos; `' 66'`: 19 rasgos). No tienen nombre/color de capa y no pueden activarse en el panel; el generador las omite (no se dibujan ni entran a búsqueda).
  - Capas activas iniciales por corte: las que marca `activo=true` en la fuente (p. ej. corte 01: `012`; corte 12: `012`, `342`, `34B`, `3A0`, `425`, `502`; corte 13: `012`).
  - Estadísticas `012`: corte 01 = 5,713 manzanas / 130.9 ha; corte 09 = 683 / 550.9 ha; corte 13 = 49,222 / 45,064.2 ha.
  - Bounds globales: `[[19.18322, -99.32624], [19.59064, -98.96009]]`.
  - El corte 13 trae `corte_txt="1993"` pero su texto de título dice `EN EL AÐO DE 1994`; se usa el año de `capas.parquet` (`1993`) y el título se normaliza a `La Ciudad de México`.

### Símbolo decorativo del título

El símbolo se configura **por corte** (en cortes tempranos son 2 arcos + 13 líneas; en 10–11 cambia a líneas y en 12–13 no existe):

| Corte | Arcos `(cuadro_x, cuadro_y)` | Bbox de líneas 2 vértices `(x0,y0,x1,y1)` | Excluidos |
|---|---|---|---|
| 01 | (487954.4156, 2151421.8641); (488468.7664, 2151462.1996) | (487700, 2150650, 488700, 2151450) | 15 |
| 02 | (487520.1357, 2151444.6771); (488034.4866, 2151485.0126) | (487300, 2150700, 488250, 2151500) | 15 |
| 03 | (488039.0601, 2151479.0864); (488553.4109, 2151519.4219) | (487800, 2150750, 488770, 2151520) | 15 |
| 04 | (487172.6970, 2151197.7854); (487687.0478, 2151238.1209) | (486950, 2150450, 487900, 2151240) | 15 |
| 05 | (487540.3644, 2151309.7479); (488054.7153, 2151350.0834) | (487300, 2150550, 488270, 2151350) | 15 |
| 06 | (487419.0865, 2151269.6093); (487933.4374, 2151309.9448) | (487180, 2150520, 488150, 2151320) | 15 |
| 07 | (487447.9588, 2151199.4151); (487962.3096, 2151239.7506) | (487220, 2150450, 488180, 2151250) | 15 |
| 08 | (487304.3816, 2151636.0391); (487818.7325, 2151676.3746) | (487070, 2150890, 488030, 2151690) | 15 |
| 09 | (487516.6490, 2151540.9752); (488031.0006, 2151581.3107) | (487300, 2150800, 488250, 2151700) | 15 |
| 10 | — | (481600, 2151380, 482740, 2152300) | 15 |
| 11 | — | (489100, 2152900, 491700, 2153500) | 14 |
| 12–13 | — | — | 0 |

- Las funciones `es_simbolo_arco` / `es_simbolo_polilinea` deben consultar la configuración del corte cuando exista (retrocompatible con las ciudades que usan configuración única).
- Los textos de capa `012` siguen siendo el título del corte y no se dibujan.

### Reparación de codificación del corte 13

El export del corte 13 contiene caracteres heredados en nombres de capas, textos y rasgos. Se deben normalizar en `build_data.py` antes de generar JSON y búsqueda:

`Ð→Ñ`, `Ý→í`, `¾→ó`, `▄→ü`, `³→ü`, `ß→á`, `Ú→é`.

- Aplica a nombres de capas, `nombre`/`concepto` de rasgos, `cadena` de textos, títulos y `buscar.json`.
- En los datos actuales de las seis ciudades no aparecen estos caracteres; la normalización no cambia sus salidas.
- Tras reparar, los nombres de capas son consistentes entre cortes (p. ej. `101` = `Río`, `20H` = `Callejón`, `210` = `Vía de ferrocarril`); se conserva la regla de que un layer puede cambiar de color entre cortes (`125` cambia de `7` a `15` entre 12 y 13) manteniendo el color más reciente en el catálogo global.
- Se verifica que ningún JSON (descomprimido) de `CDMX` contenga los caracteres `Ð Ý ¾ ▄ ³ ß Ú`.

### Títulos

- `ACENTOS_TITULO` agrega `"mexico": "México"`; `CONECTORES_TITULO` agrega `"e"` (para `e Imperial`) sin afectar las ciudades existentes.
- `construir_titulo` reconoce `EN EL AÑO DE 1994` una vez reparado `AÐO → AÑO`, por lo que el corte 13 queda como `La Ciudad de México`.

### Peso y precompresión

- Peso medido de los JSON sin comprimir de `CDMX`: ~48.2 MB (`cortes/13.json` ~25.5 MB, `cortes/12.json` ~10.1 MB, `buscar.json` ~2.1 MB).
- Con gzip y hillshade WebP a calidad 65 para CDMX, `web/public` queda en **~23.3 MB**: `CDMX` ~11.5 MB (JSON comprimidos ~6.9 MB + relieve ~4.4 MB) y las seis ciudades existentes ~11.8 MB (antes ~40.8 MB).
- Presupuesto de pruebas: **`CDMX < 12 MB`**, **`web/public < 32 MB`** y el resto de ciudades `< 12 MB`.

## New Behavior

### 1. Formato comprimido de datos (`.json.gz`)

- **Todos** los JSON de `web/public/data/` se guardan **únicamente** como `.json.gz` (sin duplicar `.json`):
  - `ciudades.json.gz`
  - `<localidad>/meta.json.gz`
  - `<localidad>/buscar.json.gz`
  - `<localidad>/hillshade.json.gz`
  - `<localidad>/terreno.json.gz`
  - `<localidad>/cortes/NN.json.gz`
- Los archivos gzip se generan de forma determinista (`compresslevel=9`, `mtime=0`) y atómica, con un helper compartido en `scripts/publicacion.py` (p. ej. `escribir_json_gz`) usado por `build_data.py`, `build_context.py` y `build_ciudades.py`.
- `build_context.py` lee `meta.json.gz` al generar relieve/terreno y escribe `hillshade.json.gz` y `terreno.json.gz`; `build_ciudades.py` lee `meta.json.gz` y escribe `ciudades.json.gz`.
- Los JSON existentes de las seis ciudades se convierten sin pérdida a `.json.gz` (mismo contenido y conteos; sin cambios en sus datos) y se eliminan los `.json` antiguos de `web/public/data`. Los generadores quedan actualizados para producir directamente `.json.gz`.

### 2. Carga en el frontend

- `web/lib/datos.ts` (`pedirJson`) pide siempre la ruta `.json.gz`, descomprime el cuerpo con `DecompressionStream("gzip")` y lo parsea como JSON; conserva el `AbortSignal`, los mensajes de error HTTP y el manejo de respuestas inválidas.
- Se usa `DecompressionStream`, disponible en navegadores modernos objetivo (Chrome/Edge 80+, Firefox 113+, Safari 16.4+). Si el navegador no lo soporta, se muestra un error claro (no se mantienen copias `.json` sin comprimir).
- Los `.gz` se sirven como archivos estáticos desde `web/public`/`web/out` y GitHub Pages; no se requieren cabeceras, reescrituras ni backend. El `Content-Encoding: gzip` que ya aplica GitHub Pages en tránsito sigue funcionando.
- `meta.json.gz`, `ciudades.json.gz`, `buscar.json.gz`, `hillshade.json.gz`, `terreno.json.gz` y `cortes/NN.json.gz` se leen con el mismo helper; no cambia el formato interno de los datos.

### 3. Ciudad, id, slug y URL

- `scripts/build_data.py`:
  - Agregar `"CDMX"` a `CIUDADES` con `nombre: "Ciudad de México"`, `fuente: "Distrito"`, `slug: "cdmx"`, `simbolos` por corte y sin restricción de cortes (publica los 13).
  - Leer la carpeta fuente con `cfg.get("fuente", args.city)`; escribir en `web/public/data/CDMX`; `meta.json.gz` con `localidad: "CDMX"`, `ciudad: "Ciudad de México"` y `slug: "cdmx"`.
  - Aplicar la reparación de codificación y el manejo de títulos descritos arriba.
- `scripts/build_ciudades.py`:
  - Agregar `CDMX` al final de `ORDEN`.
  - Incluir `slug` en `ciudades.json.gz` cuando `meta.json.gz` lo tenga; el índice queda con `{"id":"CDMX","nombre":"Ciudad de México","slug":"cdmx"}` al final.
- `web/lib/tipos.ts` / `web/lib/datos.ts`: `CiudadResumen` y `Meta` aceptan `slug?: string`; `esCiudades` valida que, si existe, sea string no vacío.
- `web/lib/urlCiudad.ts`:
  - Helper de slug usa `ciudad.slug ?? slugCiudad(ciudad.nombre)` para URLs canónicas.
  - `ciudadDesdeUrl` acepta el slug (`cdmx`), el slug derivado del nombre (`ciudad-de-mexico`) y el id (`CDMX`, sin distinguir mayúsculas).
  - La URL canónica es `https://zoroastromx2.github.io/Ciudades_capitales/?ciudad=cdmx`; el resto de parámetros (`anio`, `vista`, `capas`) se conserva igual.
  - Las seis ciudades existentes mantienen sus slugs actuales.

### 4. Interfaz con 13 cortes

- CDMX funciona como ciudad multi-corte normal: slider `01`–`13`, reproducir, comparar, huella fantasma, vista dividida, gráfica de crecimiento, recorrido, búsqueda, ficha, exportación PNG, tema y PWA.
- No se requiere lógica especial de “un solo corte”; el corte inicial es `01` (1519) y el resto se carga bajo demanda como en las demás ciudades.
- La capa `100` (Cuerpos de agua) de CDMX se anima automáticamente al activarse, igual que en el resto del sitio.

### 5. Relieve y terreno

- Con los bounds globales y `pad=0.05`, `build_context.tiles_dem` devuelve dos tiles Copernicus GLO-30:
  - `copernicus_N19_W100.tif` (`Copernicus_DSM_COG_10_N19_00_W100_00_DEM`)
  - `copernicus_N19_W099.tif` (`Copernicus_DSM_COG_10_N19_00_W099_00_DEM`)
- Se genera el mosaico para `web/public/data/CDMX/hillshade*.webp`, `hillshade.json.gz` (variantes 0.5/1/1.5/2) y `terreno.json.gz` 257×257; `tile_dem` sigue fallando al recibir un área de más de un tile.
- `build_context.py` acepta `--calidad-webp` (por defecto 82); CDMX se genera con `--calidad-webp 65` para que `CDMX` quepa en `< 12 MB`.

## Supuestos

1. “Ciudad de México 09” con la respuesta “los 13 cortes 01–13” significa publicar **todos** los cortes de `Distrito`; no se excluye ninguno por peso.
2. El id interno/carpeta es `CDMX`; el nombre visible es `Ciudad de México`; el slug canónico es `cdmx`; la carpeta fuente es `Distrito` y solo se lee.
3. La opción elegida para optimizar peso es precomprimir **todos** los JSON de datos como `.json.gz` sin pérdida; no se simplifican ni redondean coordenadas y no se recortan capas.
4. El corte 13 tiene codificación heredada y título con año 1994; el año oficial es `1993` (`capas.corte_txt`) y los textos se reparan con la tabla indicada.
5. El símbolo decorativo de 12–13 no existe en la fuente con el patrón de 13–15 rasgos; si se detecta uno posteriormente, se configura y prueba en otro cambio.
6. Las pruebas de navegador cargan el corte inicial (01) y, si acaso, cortes ligeros; la integridad de los cortes 12–13 se valida en pruebas de datos/JSON para no volver frágil el navegador por archivos grandes.
7. Los navegadores soportados deben tener `DecompressionStream` (navegadores modernos con WebGL2); no se incluye un inflador JavaScript de respaldo ni copias `.json` sin comprimir.
8. Los JSON de las seis ciudades existentes se convierten sin cambiar su contenido; las pruebas de fidelidad siguen comparando los mismos datos.

## Project Structure

```text
scripts/publicacion.py        # helper escribir_json_gz determinista y publicación atómica
scripts/build_data.py         # CDMX: fuente Distrito, slug, 13 cortes, símbolos por corte, reparación de textos y títulos, salida .json.gz
scripts/build_context.py      # lee meta.json.gz; escribe hillshade.json.gz y terreno.json.gz; mosaico N19_W100 + N19_W099
scripts/build_ciudades.py     # ORDEN con CDMX al final; lee meta.json.gz; escribe ciudades.json.gz con slug
web/lib/tipos.ts              # slug opcional en CiudadResumen/Meta
web/lib/datos.ts              # pedirJson sobre .json.gz + DecompressionStream; validación de slug
web/lib/urlCiudad.ts          # slug canónico cdmx y alias de lectura
web/lib/urlCiudad.test.ts     # pruebas de slug cdmx, alias y URLs existentes
web/public/data/              # solo .json.gz + hillshade*.webp
web/public/data/CDMX/         # 13 cortes .json.gz, meta/buscar/hillshade/terreno .json.gz
web/public/data/ciudades.json.gz # índice con CDMX/slug cdmx al final
tests/test_data.py            # lee .json.gz; valida CDMX, 13 cortes, totales, símbolos, relieve, terreno, DEM y peso
tests/test_generadores.py     # configuración, fuente Distrito, símbolos por corte, títulos, orden y escritura gzip
tests/test_browser.py         # abre ?ciudad=cdmx, valida CDMX, actualiza lista de ciudades
README.md                     # 7 ciudades, fuente Distrito, comandos CDMX, formato .json.gz y tiles DEM
SPEC-ciudad-de-mexico.md      # este documento
```

## Testing Strategy

- **Python (`tests/test_data.py`):**
  - Todos los helpers de lectura (`cargar_meta`, `cargar_corte`, hillshade, terreno, `ciudades.json`) leen `.json.gz` con `gzip.decompress`; se verifica que no queden archivos `.json` sueltos bajo `web/public/data/`.
  - `ciudades.json.gz` contiene las 7 ciudades en orden; CDMX = `{"id":"CDMX","nombre":"Ciudad de México","slug":"cdmx"}`.
  - CDMX tiene 13 cortes `01`–`13`, años y títulos de la tabla, CRS `EPSG:32614`, bounds dentro de lat `19.1–19.65` / lon `-99.4 – -98.9`, 18–106 capas según corte y 136 en el catálogo global; `012` = 5,713/130.9 en 01 y 49,222/45,064.2 en 13; features totales 188,672; `buscar.json.gz` con 33,853 entradas consistentes; sin `tabla: "B"`; sin textos/arcos `012` de título ni símbolos decorativos según corte; sin capas desconocidas (`' 10'`, `' 66'`).
  - Ningún JSON descomprimido de CDMX contiene `Ð Ý ¾ ▄ ³ ß Ú`; capas reparadas (`101` `Río`, `20H` `Callejón`, `210` `Vía de ferrocarril`); color de `125` en 12 vs 13 preservado por corte y catálogo con el más reciente.
  - Los JSON de las seis ciudades existentes conservan exactamente sus contenidos/conteos tras la conversión a `.json.gz`.
  - `test_fondo_relieve` / `test_terreno_3d`: CDMX incluido; variantes, 257×257, bounds y elevaciones urbanas; `test_config_ciudad_y_tile_dem`: `tiles_dem(CDMX)` = `copernicus_N19_W100.tif` + `copernicus_N19_W099.tif` y `tile_dem` falla por múltiples tiles.
  - Peso: `CDMX < 12 MB`; total `web/public < 32 MB`; resto de ciudades `< 12 MB`.
  - Fidelidad contra fuente (con `SIHCA_SOURCE`): ruta fuente `cfg.get("fuente", localidad)`; comparar nombres reparados y validar exclusiones de símbolo por corte: 15 en 01–10, 14 en 11, 0 en 12–13; títulos excluidos por corte.
- **Python (`tests/test_generadores.py`):**
  - `construir_titulo` con `LA CIUDAD DE MEXICO TENOCHTITLAN` + `EN EL AÑO DE 1519` → `La Ciudad de México Tenochtitlan`; con `EN EL AÑO DE 1994` → `La Ciudad de México`; con líneas de 03 → `... e Imperial ...`.
  - Símbolos por corte de CDMX (arcos/bbox de la tabla) y compatibilidad con configs de una sola entrada (AGUASCA, HERMOSIL, etc.).
  - `build_ciudades` ordena CDMX al final, conserva `slug` y escribe `ciudades.json.gz`; helper gzip produce bytes deterministas y JSON equivalente al original.
- **Vitest:** `slugCiudad`/URL usan `slug: "cdmx"`; `ciudadDesdeUrl` acepta `cdmx`, `CDMX`, `ciudad-de-mexico`; `urlConCiudad`/`urlConEstado` generan `?ciudad=cdmx`; el resto de slugs no cambia; `esCiudades` acepta/valida `slug` opcional.
- **Navegador (`tests/test_browser.py`):**
  - Actualizar la lista esperada de `#selector-ciudad` a `AGUASCA,MEXICALI,LAPAZ,CAMPECHE,SALTILLO,HERMOSIL,CDMX`.
  - Abrir `/?ciudad=cdmx`: selector `CDMX`, año `1519`, título `La Ciudad de México Tenochtitlan`, `Corte 1 de 13`, `resumen-manzanas` `5713`, `dataset.edificios > 0`, `dataset.terreno === "visible"`, `aria-label`/`document.title` con `Ciudad de México`, URL canónica `?ciudad=cdmx`.
  - Cambiar a un corte ligero (p. ej. `09`, 1880) y verificar título `La Ciudad de México`, año, búsqueda y capa de agua sin errores; cambiar ciudad a otra y de vuelta conserva el comportamiento actual.
  - Verificar que la carga de JSON comprimidos funciona en Chrome headless (DecompressionStream) y que todas las pruebas V1–V15 existentes siguen pasando; los cortes pesados 12–13 se cubren en datos.
- **Manual:** abrir `?ciudad=cdmx`, recorrer cortes 01, 09, 12 y 13; revisar edificios, etiquetas reparadas, capas, relieve, búsqueda, ficha, comparación y URL; verificar que no existan `.json` sin comprimir y medir peso/tiempos en GitHub Pages.

## Commands

```powershell
$env:SIHCA_SOURCE = "E:\Disco D\IRIS 4.0\2026\SIHCA\EXPORT_GEO"

# 13 cortes de CDMX desde la carpeta fuente Distrito; escribe .json.gz
python scripts\build_data.py --city CDMX

# Relieve y terreno (lee meta.json.gz; descarga Copernicus N19_W100 y N19_W099 si no están en caché)
python scripts\build_context.py --out web\public\data\CDMX --cache "%TEMP%\sihca_contexto" --calidad-webp 65

# Índice de ciudades con CDMX al final (escribe ciudades.json.gz)
python scripts\build_ciudades.py --out web\public\data

# Convertir los JSON existentes de las seis ciudades a .json.gz (sin cambiar contenido)
# mediante el helper de publicación; luego verificar que no queden .json en web\public\data

# Frontend y pruebas
cd web
npm run typecheck
npm run lint
npm test
npm run build
cd ..
$env:NEXT_PUBLIC_BASE_PATH = "/Ciudades_capitales"
python -m unittest discover -s tests -v
```

## Boundaries

- **Always:** conservar las seis ciudades existentes, sus slugs, URLs, orden y la ciudad inicial `AGUASCA`; leer `EXPORT_GEO` solo en lectura; generar `.json.gz` con los scripts (nunca a mano); reparar la codificación heredada del corte 13; excluir símbolos decorativos y textos de título; respetar el presupuesto `CDMX < 12 MB` y total `< 32 MB`; ejecutar typecheck, lint, Vitest, build y pruebas Python/navegador antes de commit; mantener el sitio estático sin backend ni dependencias nuevas.
- **Ask first:** dejar copias `.json` sin comprimir o añadir un inflador JS de respaldo; no comprimir los JSON de las seis ciudades existentes; simplificar/redondear coordenadas o recortar capas; cambiar id `CDMX`, slug `cdmx`, nombre visible o posición en el menú; agregar alias no listados; cambiar el formato de `ciudades.json.gz` más allá del `slug` opcional.
- **Never:** modificar archivos de `EXPORT_GEO`; incluir `bloques_texto`; dejar caracteres heredados (`Ð Ý ¾ ▄ ³ ß Ú`) en CDMX; inventar cortes o símbolos; romper enlaces existentes (`?ciudad=sonora`, etc.); introducir servicios externos, backend o dependencias; omitir pruebas de fidelidad cuando `SIHCA_SOURCE` esté configurado.

## Success Criteria

1. El selector muestra 7 ciudades con **Ciudad de México** (`CDMX`, slug `cdmx`) al final; `?ciudad=cdmx` (y alias `cdmx`/`CDMX`/`ciudad-de-mexico`) abre la ciudad; las URLs de las seis ciudades anteriores no cambian.
2. CDMX publica los **13 cortes `01`–`13`** (1519–1993) con los años, títulos, capas y features de la tabla (188,672 features, 33,853 entradas de búsqueda), sin símbolos decorativos ni textos de título, sin capas desconocidas ni caracteres heredados, con relieve/terreno 257×257 desde los tiles `N19_W100` y `N19_W099` y con edificios, capas, etiquetas, agua animada, búsqueda, ficha, comparación, tour, PNG, tema y PWA funcionando sin errores JS.
3. Todos los JSON de datos existen únicamente como `.json.gz` deterministas y el frontend los descomprime con `DecompressionStream`; `CDMX < 12 MB`, `web/public < 32 MB`; no hay archivos `.json` sueltos bajo `web/public/data/`.
4. `typecheck`, `lint`, Vitest, build estático y todas las pruebas Python/navegador pasan; GitHub Pages publica las 7 ciudades con CDMX.

## Out of Scope (Deferred)

- Simplificar o redondear geometrías para reducir aún más el tamaño: se difiere porque gzip ya cumple el presupuesto sin pérdida.
- Cargar capas individuales por separado (lazy loading por capa): se difiere; con gzip la carga inicial y el peso ya son manejables.
- Importar las demás carpetas de `EXPORT_GEO` (Colima, Mérida, Oaxaca, etc.): cada una requiere revisar cortes, símbolos y codificación.
- Reparar codificación heredada de otras fuentes fuera de la tabla identificada.
- Añadir alias de URL adicionales como `distrito` si no son necesarios.

## Open Questions

1. ¿Confirmas comprimir todos los JSON de las 7 ciudades (no solo CDMX) y asumir el requisito de navegadores modernos con `DecompressionStream`? El spec asume que sí.
