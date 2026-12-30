# Spec Delta: Guadalajara y Monterrey + nombres de capitales — V17

Status: implemented

## Objetivo

Agregar **Guadalajara** (`GUADALA`) y **Monterrey** (`MONTERRE`) como ciudades octava y novena del SIHCA, con todos sus cortes disponibles y todas las funciones V1–V16: manzanas/edificios simulados, capas y etiquetas, agua animada, relieve/terreno, búsqueda, ficha, fuentes, gráfica, comparación/vista dividida, recorrido, exportación PNG, tema, atajos, URL compartible y PWA.

Como el menú usará nombres de capitales (Guadalajara y Monterrey), también se corrigen las siete ciudades existentes para mostrar el nombre de su capital en el menú, conservando sus ids internos y **alias de compatibilidad** para las URLs antiguas. Ambas ciudades nuevas se agregan al final, después de CDMX.

## Corrección de nombres de ciudades existentes

Hoy las siete ciudades existentes se muestran con nombre de estado/entidad; se cambian a nombre de capital manteniendo carpetas/ids y datos de cortes intactos:

| Id/carpeta | Nombre anterior | Nombre nuevo | Slug canónico | Alias de URL anterior |
|---|---|---|---|---|
| AGUASCA | Aguascalientes | Aguascalientes | `aguascalientes` | — |
| MEXICALI | Baja California | Mexicali | `mexicali` | `baja-california` |
| LAPAZ | Baja California Sur | La Paz | `la-paz` | `baja-california-sur` |
| CAMPECHE | Campeche | Campeche | `campeche` | — |
| SALTILLO | Coahuila | Saltillo | `saltillo` | `coahuila` |
| HERMOSIL | Sonora | Hermosillo | `hermosillo` | `sonora` |
| CDMX | Ciudad de México | Ciudad de México | `cdmx` | `ciudad-de-mexico` (ya aceptado por slug del nombre) |
| GUADALA | — | Guadalajara | `guadalajara` | — |
| MONTERRE | — | Monterrey | `monterrey` | — |

- Las URLs antiguas (`?ciudad=baja-california`, `?ciudad=baja-california-sur`, `?ciudad=coahuila`, `?ciudad=sonora`, además de los ids) siguen abriendo la ciudad correcta; al sincronizar la URL se escribe el slug canónico nuevo (`mexicali`, `la-paz`, `saltillo`, `hermosillo`).
- El botón **Copiar enlace** copia la URL canónica con el slug nuevo; las pruebas existentes de URL/copiado se actualizan para reflejarlo y se añade una prueba de que los enlaces antiguos siguen resolviendo.
- `meta.ciudad` cambia al nombre de la capital en las ciudades renombradas para que el título del documento, `aria-label` del mapa, encabezado, recorrido y ficha usen el nombre nuevo. Los cortes, capas, coordenadas y búsqueda no cambian.

## Fuente y datos

### Guadalajara (`GUADALA`)

- Fuente: `EXPORT_GEO/GUADALA`, 9 cortes `01, 03, 04, 06, 08, 10, 12, 14, 17`; CRS `EPSG:32613`.
- Títulos derivados: **`Ciudad de Guadalajara`** en todos los cortes (se elimina `EN EL AÑO DE …`).
- Símbolo decorativo del título: 2 arcos + 13 líneas `012`, con las mismas coordenadas en todos los cortes:
  - Arcos `(cuadro_x, cuadro_y)`: `(666753.7, 2294100.9)` y `(667782.4, 2294181.6)`; los cortes 12 y 17 traen un tercer arco legítimo que se conserva.
  - Bbox de líneas 2 vértices: `(666300.0, 2292600.0, 668200.0, 2294200.0)`; excluye 13 líneas por corte (15 rasgos con los 2 arcos).
- Capas desconocidas: los cortes 06, 08, 10, 12 y 14 contienen features en layer `'0'` (sin nombre/color en `capas.parquet`, 1,272 features en total); se omiten como en CDMX.

| Corte | Año | Capas | Features |
|---|---|---|---|
| 01 | 1595 | 13 | 705 |
| 03 | 1745 | 16 | 968 |
| 04 | 1800 | 16 | 1,233 |
| 06 | 1863 | 28 | 1,343 |
| 08 | 1896 | 40 | 1,518 |
| 10 | 1920 | 41 | 2,760 |
| 12 | 1942 | 48 | 9,120 |
| 14 | 1960 | 56 | 8,482 |
| 17 | 1993 | 64 | 27,113 |

- Total: **53,242 features**, **6,867 entradas de búsqueda**, catálogo global de **75 capas**.
- Estadísticas `012`: corte 01 = 43 manzanas / 27.7 ha; corte 17 = 12,265 / 8,165.9 ha.
- Bounds globales: `[[20.5985, -103.40671], [20.7422, -103.26292]]`; un solo tile DEM `copernicus_N20_W104.tif` (`N20_W104`).

### Monterrey (`MONTERRE`)

- Fuente: `EXPORT_GEO/MONTERRE`, 7 cortes `01`–`07`; CRS `EPSG:32614`.
- Títulos derivados: **`Ciudad de Monterrey`** en todos los cortes.
  - La fuente del corte 07 escribe `CIUDAD MONTERREY EN EL AÑO DE 1993` (sin `DE`); se corrige el título derivado a `Ciudad de Monterrey` (p. ej. tabla/mapa de corrección de título por corte o regla equivalente en `construir_titulo`/configuración de ciudad).
- Símbolo decorativo del título: no tiene arcos; son líneas `012` con un dibujo tipo cerro/cruz que varía de trazo por corte. Se excluye por bbox con configuración por corte:
  - 01: `(359220, 2855780, 360960, 2856180)` — 28 rasgos.
  - 02: `(358260, 2855770, 360000, 2856170)` — 28 rasgos.
  - 03: `(358980, 2856280, 360720, 2856680)` — 28 rasgos.
  - 04: `(358950, 2856750, 360680, 2857150)` — 28 rasgos.
  - 05: `(358950, 2857070, 360680, 2857470)` — 28 rasgos.
  - 06: `(359010, 2856460, 360740, 2856860)` — 28 rasgos.
  - 07: `(358760, 2859380, 360490, 2859780)` — 14 rasgos.
- Colores heredados del corte 07: la fuente usa códigos de paleta antiguos (`221`, `226`, `241`, `249`, `250`, `251`, `253`). Se normalizan a la paleta estándar del sitio:
  - `221 → 35` (ferrocarril), `226 → 30` (metro), `241 → 15` (cerro),
  - `249 → 7` (calles), `250 → 6` (asentamientos), `251 → 5` (agua), `253 → 3` (equipamiento).
- Carácter heredado `■` (U+25A0) en 3 textos del corte 07 (`PING■INO`, `CIG■EÑA`, `PRIV. JAG■EY`): se repara a `ü`/`Ü` según mayúsculas (`PINGÜINO`, `CIGÜEÑA`, `PRIV. JAGÜEY`).

| Corte | Año | Capas | Features |
|---|---|---|---|
| 01 | 1765 | 8 | 358 |
| 02 | 1846 | 12 | 1,129 |
| 03 | 1894 | 26 | 3,290 |
| 04 | 1922 | 34 | 5,373 |
| 05 | 1945 | 39 | 10,946 |
| 06 | 1970 | 48 | 24,585 |
| 07 | 1993 | 60 | 36,227 |

- Total: **81,908 features**, **8,128 entradas de búsqueda**, catálogo global de **67 capas**.
- Estadísticas `012`: corte 01 = 190 manzanas / 1.3 ha; corte 07 = 11,100 / 6,112.7 ha.
- Bounds globales: `[[25.50423, -100.40545], [25.85113, -100.18613]]`; un solo tile DEM `copernicus_N25_W101.tif` (`N25_W101`).

### Peso

- Los JSON comprimidos miden ~1.65 MB para `GUADALA` y ~2.38 MB para `MONTERRE`; con relieve/terreno a calidad WebP 65 quedan en **2.75 MB** y **4.87 MB**, y `web/public` en **30.83 MB** (presupuesto `< 32 MB`, cada ciudad `< 12 MB`).
- Se usa `--calidad-webp 65` para Guadalajara y Monterrey, igual que en CDMX, para mantener el presupuesto; cualquier aumento requiere aprobación.

## New Behavior

### 1. Configuración y datos

- `scripts/build_data.py`:
  - Agregar `"GUADALA"` a `CIUDADES` con `nombre: "Guadalajara"`, sus arcos y bbox de símbolo.
  - Agregar `"MONTERRE"` a `CIUDADES` con `nombre: "Monterrey"` y `simbolos` por corte (01–07); corregir el título del corte 07 a `Ciudad de Monterrey`.
  - Cambiar los `nombre` de las ciudades existentes a `Mexicali`, `La Paz`, `Saltillo` y `Hermosillo` (AGUASCA, CAMPECHE y CDMX conservan su nombre); actualizar `meta.json.gz` de esas ciudades (ciudad y alias) sin tocar sus cortes.
  - Agregar `aliases` a la configuración/meta de MEXICALI (`baja-california`), LAPAZ (`baja-california-sur`), SALTILLO (`coahuila`) y HERMOSIL (`sonora`); escribir el campo en `meta.json.gz` y propagarlo a `ciudades.json.gz`.
  - Agregar a `reparar_texto` el carácter `■ → ü/Ü` y crear/activar la normalización de colores heredados (`REEMPLAZOS_COLOR`) usada al leer `capas.parquet`, tanto por corte como en el catálogo global.
  - El filtrado de capas desconocidas (`'0'` en GUADALA) ya está implementado en `consultar_corte`; no requiere lógica nueva salvo verificar los conteos.
- `scripts/build_ciudades.py`: agregar `GUADALA` y `MONTERRE` al final de `ORDEN` en ese orden:
  `AGUASCA, MEXICALI, LAPAZ, CAMPECHE, SALTILLO, HERMOSIL, CDMX, GUADALA, MONTERRE`; incluir `aliases` cuando `meta.json.gz` lo tenga.
- Generar `web/public/data/GUADALA/` (9 cortes, meta, buscar, hillshade, terreno en `.json.gz`) y `web/public/data/MONTERRE/` (7 cortes, meta, buscar, hillshade, terreno en `.json.gz`), y actualizar `ciudades.json.gz` y los `meta.json.gz` renombrados.

### 2. URL, menú y UI

- `web/lib/tipos.ts` / `web/lib/datos.ts`: `CiudadResumen` y `Meta` aceptan `aliases?: string[]`; `esCiudades` valida que, si existen, sean strings no vacíos.
- `web/lib/urlCiudad.ts`:
  - `ciudadDesdeUrl` acepta el slug canónico (`slug` explícito o derivado del `nombre`), el id y cualquier alias de `aliases`.
  - `urlConCiudad`/`urlConEstado` escriben el slug canónico: `aguascalientes`, `mexicali`, `la-paz`, `campeche`, `saltillo`, `hermosillo`, `cdmx`, `guadalajara`, `monterrey`.
  - Los alias antiguos siguen abriendo la ciudad correcta y la URL se sincroniza al slug canónico nuevo.
- El menú muestra **9 ciudades**: Aguascalientes, Mexicali, La Paz, Campeche, Saltillo, Hermosillo, Ciudad de México, Guadalajara y Monterrey, en ese orden. El valor de cada `<option>` sigue siendo el id de carpeta (`AGUASCA`, `MEXICALI`, …, `GUADALA`, `MONTERRE`).
- Ambas ciudades nuevas son multi-corte normales con slider, reproducción, comparación, vista dividida, gráfica, tour, búsqueda, ficha, PNG, tema y PWA; capa `100` de agua animada funciona al activarse (incluido Monterrey 1993 tras normalizar `251 → 5`).

### 3. Relieve

- `build_context.py` genera relieve/terreno con un solo tile DEM en cada ciudad:
  - `GUADALA`: `copernicus_N20_W104.tif` (`Copernicus_DSM_COG_10_N20_00_W104_00_DEM`).
  - `MONTERRE`: `copernicus_N25_W101.tif` (`Copernicus_DSM_COG_10_N25_00_W101_00_DEM`).
- `hillshade*.webp`, `hillshade.json.gz` (variantes 0.5/1/1.5/2) y `terreno.json.gz` 257×257; se usa `--calidad-webp` por defecto (82) salvo que el peso lo requiera.

## Supuestos

1. El menú usa nombres de **capitales** para todas las ciudades: las nuevas son **Guadalajara** y **Monterrey** (`GUADALA`/`MONTERRE`, slugs `guadalajara`/`monterrey`), y las siete existentes se renombran según la tabla anterior conservando sus ids/carpetas y alias de URL antigua.
2. Se publican todos los cortes disponibles de cada carpeta fuente; no se filtra ninguno.
3. El título del corte 07 de Monterrey se corrige a **`Ciudad de Monterrey`** (la fuente omite `DE`).
4. El símbolo de Monterrey se excluye con las bboxes y conteos por corte indicados aunque su dibujo varíe respecto al símbolo estándar de 2 arcos + 13 líneas.
5. Los colores heredados de Monterrey 1993 se normalizan para que la ciudad use la paleta estándar, el agua se anime y las capas sean legibles; se conserva el color por corte ya normalizado.
6. El presupuesto de peso sigue siendo `web/public < 32 MB` y cada ciudad `< 12 MB`; si no se cumple, se ajusta la calidad WebP o se pide aprobación antes de subir el límite.
7. Las URLs antiguas basadas en nombres de estado (`baja-california`, `baja-california-sur`, `coahuila`, `sonora`) no se rompen: quedan como alias y la URL visible pasa al slug de la capital.

## Project Structure

```text
scripts/build_data.py          # configs GUADALA/MONTERRE, nombres de capitales, aliases, símbolos, título corregido, ■ y colores
scripts/build_ciudades.py      # ORDEN con GUADALA/MONTERRE al final; propaga aliases
web/lib/tipos.ts               # aliases opcional en CiudadResumen/Meta
web/lib/datos.ts               # validación de aliases
web/lib/urlCiudad.ts           # lectura de aliases y slugs canónicos de capitales
web/lib/urlCiudad.test.ts      # pruebas de slugs nuevos, alias antiguos y URLs canónicas
web/public/data/*/meta.json.gz # ciudad/aliases actualizados en las ciudades renombradas
web/public/data/GUADALA/       # 9 cortes + meta/buscar/hillshade/terreno en .json.gz
web/public/data/MONTERRE/      # 7 cortes + meta/buscar/hillshade/terreno en .json.gz
web/public/data/ciudades.json.gz # índice con 9 ciudades y aliases
tests/test_data.py             # valida ambas ciudades, renombres, conteos, búsqueda, relieve, DEM, peso y fidelidad
tests/test_generadores.py      # configuración, nombres, aliases, símbolos, colores, texto ■ y orden de ciudades
tests/test_browser.py          # lista de 9 ciudades, URLs nuevas y compatibilidad de URLs antiguas
README.md                      # 9 ciudades con nombres de capitales, fuentes GUADALA/MONTERRE, comandos y DEM
SPEC-guadalajara-monterrey.md     # este documento
```

## Testing Strategy

- **Python (`tests/test_data.py`):**
  - `ciudades.json.gz` con las 9 ciudades en orden y nombres de capital: Aguascalientes, Mexicali, La Paz, Campeche, Saltillo, Hermosillo, Ciudad de México, Guadalajara, Monterrey; incluye `aliases` en MEXICALI/LAPAZ/SALTILLO/HERMOSIL y `slug: cdmx` en CDMX.
  - `meta.ciudad` de las ciudades renombradas coincide con el nombre nuevo; sus cortes conservan los mismos features y conteos.
  - `GUADALA`: 9 cortes con años/títulos `Ciudad de Guadalajara`, 75 capas globales, total 53,242 features, 6,867 entradas de búsqueda, stats `012` 43/27.7 y 12,265/8,165.9, bounds y DEM `copernicus_N20_W104.tif`.
  - `MONTERRE`: 7 cortes con años y título `Ciudad de Monterrey` en todos (incluido 07), 67 capas globales, total 81,908 features, 8,128 entradas de búsqueda, stats `012` 190/1.3 y 11,100/6,112.7, bounds y DEM `copernicus_N25_W101.tif`; ninguna capa con colores antiguos (`221/226/241/249/250/251/253`) tras normalizar, y ningún texto con `■`.
  - Ambos: `test_fondo_relieve`, `test_terreno_3d`, `test_coordenadas_wgs84_y_bounds`, `test_simbolo_y_titulos_fuera_del_mapa`, `test_sin_bloques_texto`, `test_peso_sitio` (`web/public < 32 MB`, cada ciudad `< 12 MB`).
  - Fidelidad contra fuente: `GUADALA` excluye 15 rasgos de símbolo (2 arcos + 13 líneas) por corte y omite layers desconocidos `'0'`; `MONTERRE` excluye 28 rasgos de símbolo en 01–06 y 14 en 07, y normaliza colores/textos de la fuente antes de comparar.
- **Python (`tests/test_generadores.py`):**
  - `construir_titulo` para `CIUDAD DE GUADALAJARA EN EL AÑO DE 1595` → `Ciudad de Guadalajara`, `CIUDAD DE MONTERREY EN EL AÑO DE 1765` → `Ciudad de Monterrey` y la corrección de `CIUDAD MONTERREY EN EL AÑO DE 1993` → `Ciudad de Monterrey`.
  - Configuración de `CIUDADES` con nombres de capitales y aliases; símbolos de `GUADALA` y `MONTERRE` (bbox por corte), `reparar_texto("CIG■EÑA")` → `CIGÜEÑA`, y normalización de colores heredados.
  - `build_ciudades` ordena las 9 ciudades con `GUADALA` y `MONTERRE` al final y propaga `aliases`.
- **Vitest:** `ciudadDesdeUrl` acepta slugs nuevos (`mexicali`, `la-paz`, `saltillo`, `hermosillo`, `guadalajara`, `monterrey`), ids y alias antiguos (`baja-california`, `baja-california-sur`, `coahuila`, `sonora`, `ciudad-de-mexico`); `urlConCiudad`/`urlConEstado` escriben el slug canónico nuevo; `esCiudades` valida `aliases`.
- **Navegador (`tests/test_browser.py`):**
  - Actualizar la lista esperada de valores de `#selector-ciudad` a `AGUASCA,MEXICALI,LAPAZ,CAMPECHE,SALTILLO,HERMOSIL,CDMX,GUADALA,MONTERRE` y verificar las etiquetas visibles de capitales.
  - Abrir `?ciudad=guadalajara`: selector `GUADALA`, año 1595, título `Ciudad de Guadalajara`, manzanas 43, relieve/edificios visibles, URL canónica `guadalajara`.
  - Abrir `?ciudad=monterrey`: selector `MONTERRE`, año 1765, título `Ciudad de Monterrey`, manzanas 190, relieve/edificios visibles, URL canónica `monterrey`; cambiar al corte 07 y verificar título `Ciudad de Monterrey`, sin errores.
  - Abrir una URL antigua (`?ciudad=sonora`): muestra Hermosillo y sincroniza la URL a `?ciudad=hermosillo`; el botón Copiar enlace copia el slug canónico.
  - Todas las pruebas existentes V1–V16 siguen pasando (actualizando expectativas de nombres de estado a capital).
- **Manual:** revisar ambas ciudades en 2D y 3D, tema claro/oscuro, capa de agua (especialmente Monterrey 1993), búsqueda, ficha, comparación, URLs antiguas y peso/tiempos de carga.

## Commands

```powershell
$env:SIHCA_SOURCE = "E:\Disco D\IRIS 4.0\2026\SIHCA\EXPORT_GEO"

python scripts\build_data.py --city GUADALA
python scripts\build_data.py --city MONTERRE

python scripts\build_context.py --out web\public\data\GUADALA --cache "%TEMP%\sihca_contexto" --calidad-webp 65
python scripts\build_context.py --out web\public\data\MONTERRE --cache "%TEMP%\sihca_contexto" --calidad-webp 65

python scripts\build_ciudades.py --out web\public\data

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

- **Always:** conservar los ids/carpetas de las siete ciudades existentes, su orden y la ciudad inicial `AGUASCA`; mantener compatibilidad de las URLs antiguas mediante alias; leer `EXPORT_GEO` solo en lectura; generar `.json.gz` con los scripts (nunca a mano); excluir símbolos decorativos y textos de título; reparar codificación, títulos y colores heredados; respetar `GUADALA`/`MONTERRE < 12 MB` y `web/public < 32 MB`; ejecutar typecheck, lint, Vitest, build y pruebas Python/navegador antes de commit; mantener el sitio estático sin backend ni dependencias nuevas.
- **Ask first:** cambiar ids/carpetas de ciudad; quitar o cambiar alias de URLs antiguas; omitir cortes; superar el presupuesto de 32 MB; cambiar la paleta estándar o los colores normalizados; agregar alias de URL no listados; cambiar el orden del menú.
- **Never:** modificar `EXPORT_GEO`; incluir `bloques_texto`; dejar capas desconocidas (`'0'`) o caracteres heredados (`■`); inventar cortes/símbolos; romper enlaces existentes; introducir servicios externos, backend o dependencias; omitir pruebas de fidelidad cuando `SIHCA_SOURCE` esté configurado.

## Success Criteria

1. El selector muestra 9 ciudades con nombres de capital en orden: Aguascalientes, Mexicali, La Paz, Campeche, Saltillo, Hermosillo, Ciudad de México, Guadalajara y Monterrey; `?ciudad=guadalajara` y `?ciudad=monterrey` (y sus ids) abren las ciudades nuevas; las URLs antiguas (`?ciudad=sonora`, `?ciudad=baja-california`, etc.) siguen abriendo la ciudad correcta y muestran el slug canónico nuevo.
2. Se publican los 9 cortes de Guadalajara y los 7 de Monterrey con los años, títulos (`Ciudad de Monterrey` en todos los cortes), capas y features de las tablas (53,242 + 81,908 features; 6,867 + 8,128 entradas de búsqueda), sin símbolos decorativos ni capas desconocidas, con colores estándar, textos reparados, relieve/terreno 257×257 y todas las funciones V1–V16 sin errores JS.
3. Las siete ciudades renombradas muestran su nombre de capital en menú, encabezado, `document.title` y `aria-label`, conservan sus datos y responden a alias antiguos.
4. `web/public < 32 MB`, cada ciudad `< 12 MB`; `typecheck`, `lint`, Vitest, build estático y todas las pruebas Python/navegador pasan; GitHub Pages publica las 9 ciudades.

## Out of Scope (Deferred)

- Importar las demás carpetas de `EXPORT_GEO` (Colima, Mérida, Oaxaca, Puebla, Toluca, etc.): cada una requiere revisar cortes, símbolos, codificación y colores.
- Optimizar peso de los cortes más grandes de Monterrey/Guadalajara con simplificación geométrica: gzip ya los mantiene dentro del presupuesto.
- Corregir títulos históricos de la fuente más allá de la limpieza estándar (`EN EL AÑO DE …`) y la corrección acordada de `Ciudad Monterrey`.

## Open Questions

Sin preguntas abiertas pendientes; se asume que las ciudades existentes se renombran a sus capitales (Mexicali, La Paz, Saltillo, Hermosillo) conservando los alias de las URLs anteriores.
