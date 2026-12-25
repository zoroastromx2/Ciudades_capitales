# Spec Delta: Manzanas 3D con Next.js, React, TypeScript, MapLibre y Three.js — V2

Status: implemented (ajustes V3 en `SPEC-exageracion-hillshade.md`: exageración 3D 0–0.5× con inicio 0.10×, exageración del relieve en 5 niveles y terreno 3D de montañas; V4 en `SPEC-capas-drapeadas.md`: demás capas vectoriales, etiquetas y drapeado sobre el relieve)

## Objective

Migrar el sitio actual a una aplicación **Next.js + React + TypeScript** (exportación estática para GitHub Pages) y mostrar los polígonos de manzanas (`layer` `012`) como **bloques 3D extruidos con Three.js** dentro de un mapa **MapLibre GL JS**, conservando la línea de tiempo de los 9 cortes (1575–1993), el título histórico, las capas conmutables y el contexto de relieve/mapa base.

- **Usuario:** investigador/urbanista que quiere percibir el volumen y crecimiento de la manzana urbana en 3D, no solo como huella plana.
- **Entrega:** `web/out/` generado por `next build` (export estático) publicado en GitHub Pages en la misma URL `/Ciudades_capitales/`; sin servidor Node en producción.
- **Criterio de éxito principal:** al abrir el sitio en 1993 las 4,933 manzanas se ven como bloques 3D con perspectiva, iluminación y profundidad, y la interacción con timeline/capas sigue funcionando sin errores.

## Current Behavior

El sitio actual (`SPEC.md`, carpeta `site/`) es HTML + JS vanilla + Leaflet 2D; los datos se generan como scripts `window.SIHCA_*` (`site/data/meta.js`, `site/data/cortes/NN.js`, `site/data/hillshade.js`) y el despliegue sube `site/` directo a Pages. Esta migración reemplaza el frontend y el formato de salida de datos; conserva las reglas de negocio ya documentadas (catálogo `capas`, títulos por corte, exclusión del símbolo decorativo, colores por `capas.color`, etiquetas con `angulo` en décimas de grado y colisión greedy, relieve Copernicus local y Mapa base OSM opcional).

## New Behavior

### 1. Aplicación web y despliegue estático

- App **Next.js (App Router)** con **React** y **TypeScript** en `web/`.
- `next.config.ts` con `output: 'export'`, `trailingSlash: true`, `images: { unoptimized: true }`, `basePath`/`assetPrefix` tomados de `NEXT_PUBLIC_BASE_PATH` (en Pages: `/Ciudades_capitales`; en local: vacío).
- Un solo cliente (el navegador) y datos estáticos: nada de API routes, servidor Node, base de datos ni autenticación en producción.
- El workflow de Pages instala dependencias con `npm ci`, ejecuta lint/typecheck/tests, construye `web/out` y lo publica. Se retira el despliegue directo de `site/`.

### 2. Datos y pipeline

- `scripts/build_data.py` y `scripts/build_context.py` siguen siendo la única fuente de verdad; ahora escriben **JSON plano** en `web/public/data/`:
  - `meta.json`: mismo contenido que `meta.js` (ciudad, cortes con `corte`, `anio`, `titulo`, `capas`, `stats`, `bounds`, `capas` global).
  - `cortes/NN.json`: `FeatureCollection` de cada corte, con las mismas propiedades (`layer`, `tabla`, `num_id`, `etiqueta`, `angulo`, `altura`).
  - `hillshade.json` + `hillshade-0.5.webp`/`hillshade.webp`/`hillshade-1.5.webp`/`hillshade-2.webp`: `{fuente, bounds, variantes: [{factor, url}]}` con los 5 niveles de exageración del relieve (0× sin imagen).
  - `terreno.json`: malla de elevaciones del DEM Copernicus (`ancho`, `alto`, `bounds`, `elevacionBase`, `elevacionMin`, `elevacionMax`, `elevaciones`).
- Se eliminan los envoltorios `window.SIHCA_*` y la carpeta `site/` como frontend publicado; el contenido histórico queda en el historial de git.
- La escritura sigue siendo atómica (directorio temporal + reemplazo al final) y las validaciones de CRS/ciudad (`CIUDADES`, `tile_dem`) se conservan.
- El cliente pide `meta.json` al iniciar y `cortes/NN.json` bajo demanda (con `basePath` correcto y caché en memoria por corte); muestra estado de carga/error sin dejar la pantalla en blanco.

### 3. Mapa MapLibre + manzanas 3D con Three.js

- **Mapa base:** instancia única de `maplibregl.Map` con estilo propio mínimo (`version: 8`, sin estilo remoto obligatorio), `center`/`zoom` iniciales derivados de `meta.bounds`, **vista inicial cenital** (`pitch: 0`, `bearing: 0`), botón **3D** que inclina con `easeTo` a `pitch: 55°` / `bearing: -15°` y regresa a cenital al pulsarlo de nuevo (label alterna “3D”/“2D”); `maxPitch: 75`, zoom máximo 19.
- **Contexto (dos casillas excluyentes, igual que hoy):**
  - **Relieve** (encendido por defecto): malla 3D del DEM Copernicus (`terreno.json`) en la escena Three.js, texturizada con la variante de hillshade activa (`hillshade*.webp`); control **Exageración del relieve** de 0× a 2× en 5 niveles discretos (0.5×, default 1×). En 0× se oculta el relieve y queda fondo plano.
  - **Mapa base** (apagado): tiles OSM con `raster-saturation`/`raster-brightness` para aspecto claro; si falla la carga inicial de tiles (sin ningún tile cargado), aviso visible y regreso automático a Relieve. Una vez que OSM cargó al menos un tile, los errores aislados al hacer zoom/pan se ignoran para no cambiar de fondo. El control de exageración del relieve se deshabilita mientras está activo Mapa base.
  - Atribución visible (Copernicus GLO-30; © OpenStreetMap contributors cuando aplique).
- **Manzanas 3D (`layer` `012`):**
  - Capa custom de MapLibre (`type: 'custom'`, `renderingMode: '3d'`) que comparte el canvas/WebGL context con un `WebGLRenderer` de Three.js (`{ canvas, context, antialias: true }`).
  - La cámara de Three.js toma la matriz de MapLibre en `render(gl, matrix)` (`camera.projectionMatrix.fromArray(matrix)`); escena con `AmbientLight` + `DirectionalLight`, `depthTest` activo y `map.triggerRepaint()` en `move`/`moveend`.
  - Cada manzana se convierte de lon/lat a coordenadas Web Mercator y se extruye como prisma (tapa superior + paredes laterales, normales para iluminación) con **la misma altura visual para todas las manzanas** (`altura_m = 150 × exageración`), multiplicada por un control deslizante de **exageración vertical** en el panel (0×–0.5×, por defecto 0.10×). En 0× solo se generan tapas planas sin paredes. Es altura visual, no altura real de edificios. Las manzanas se agrupan en un solo `BufferGeometry` fusionado por corte para evitar miles de mallas; cada manzana toma su cota base del DEM en su centro para apoyarse sobre el terreno 3D cuando el relieve está activo.
  - Color sólido gris (`#737373`) para todas las manzanas (tapa y paredes); la iluminación diferencia las caras para leer el volumen y distingue el relieve/mapa base.
  - Al cambiar de corte: liberar geometrías/materiales anteriores (`dispose()`), reconstruir la geometría 3D y conservar la posición de cámara; no debe crecer la memoria GPU al recorrer los 9 cortes repetidamente.
  - Si WebGL no está disponible: mostrar mensaje claro y mantener al menos la vista 2D de respaldo o un aviso comprensible (sin pantalla en blanco).
- **Alcance de capas (actualizado en V4):** los polígonos de `layer` `012` se extruyen en 3D; las demás capas vectoriales (polígonos, líneas y puntos/etiquetas) se dibujan con panel conmutable y se drapean sobre el terreno cuando el relieve está activo.
- **Interacción:** hover/click sobre una manzana 3D identifica la capa/año con `THREE.Raycaster` y muestra un tooltip; arrastrar con botón derecho/rueda+arrastre rota e inclina el mapa (controles nativos de MapLibre); botón de reencuadre inicial. El botón “3D”/“2D” controla la inclinación.

### 4. Interfaz y paridad funcional

- Panel lateral con: eyebrow `SIHCA · Aguascalientes`, **título histórico del corte** (`meta.cortes[].titulo`), año grande, slider 0..8, botones anterior/siguiente y reproducir/pausar (sin saltos: el siguiente paso espera a que termine la carga), tarjeta de manzanas (conteo y ha), botón **3D/2D**, control deslizante **Exageración 3D** (0×–0.5×, por defecto 0.10×), sección **Contexto** (Relieve/Mapa base y **Exageración del relieve** 0×–2×, default 1×) y pie con atribuciones. Sin lista de otras capas en V1.
- Al cambiar de corte se reemplaza la geometría 3D sin acumular; errores de carga muestran aviso y conservan el corte anterior.
- Responsive básico (escritorio primero; en móvil panel inferior desplazable), controles nativos accesibles con foco visible y `aria-label`.
- El botón de reproducir y el slider se comportan igual que en V1 (1.2 s por corte, pausa al llegar a 1993).

## Supuestos

1. No existen alturas de construcción en la fuente: la extrusión es **visual, con la misma altura para todas las manzanas y ajustable con exageración vertical** (0×–0.5×, por defecto 0.10×); no representa altura real de edificios. Las alturas del relieve sí provienen del DEM Copernicus.
2. Se migra solo Aguascalientes (`AGUASCA`), los mismos 9 cortes y el mismo pipeline Python/DuckDB.
3. V1 del nuevo sitio muestra **solo manzanas 3D + panel**; otras capas vectoriales y etiquetas se difieren a V2, aunque los JSON siguen incluyendo todos los rasgos.
4. La migración **retira por completo** el frontend `site/` y su despliegue; no se mantiene una segunda versión publicada en paralelo.
5. El sitio sigue siendo 100% estático en producción (Next export); no se requiere servidor Node ni variables secretas en runtime.
6. Las versiones de Next.js, React, TypeScript, MapLibre GL JS y Three.js se fijan en `package.json`/`package-lock.json` al implementar (últimas estables compatibles).

## Tech Stack

- **Frontend:** Next.js (App Router, `output: 'export'`), React, TypeScript estricto.
- **Mapa:** `maplibre-gl` (mapa, cámara, capas raster/GeoJSON 2D, atribución).
- **3D:** `three` + `@types/three` (geometría extruida fusionada, materiales con iluminación, Raycaster para hover), integrado como capa custom de MapLibre.
- **Datos/utillaje:** JSON estático bajo `web/public/data/`; Python 3.15 + DuckDB/Pillow/rasterio/numpy para el build existente (`requirements.txt`).
- **Pruebas:** `unittest` Python para datos/build + `tests/test_browser.py` (Chrome headless/CDP) actualizado al nuevo sitio; `npm run typecheck` y `npm run build` en CI. Opcional: Vitest para funciones puras TS (proyección/extrusión/colisión) sin añadir capas de UI.
- **Deploy:** GitHub Actions → `web/out` → GitHub Pages (acciones fijadas por SHA).

## Commands

```powershell
# Datos (desde la raíz; SIHCA_SOURCE apunta al export)
python scripts\build_data.py --city AGUASCA --out web\public\data
python scripts\build_context.py --out web\public\data --cache "%TEMP%\sihca_contexto"

# Frontend
cd web
npm ci
npm run dev          # desarrollo local
npm run typecheck    # tsc --noEmit
npm run lint
npm run build        # export estático -> web\out
npm test             # Vitest para lógica pura TS

# Pruebas de datos desde la raíz
python -m unittest discover -s tests -v
```

## Project Structure

```text
web/
  package.json, package-lock.json, tsconfig.json, next.config.ts, eslint.config.*
  app/
    layout.tsx, page.tsx, globals.css
  components/
    Mapa3D.tsx        # instancia MapLibre + capa custom Three.js
    PanelCortes.tsx   # timeline, reproducción, estadísticas, 3D, exageración, contexto
  lib/
    datos.ts          # fetch/caché de meta.json y cortes/NN.json con basePath
    mercator.ts       # lon/lat -> Web Mercator, área y altura uniforme con exageración
    prismas.ts        # construcción del BufferGeometry fusionado de manzanas (cota base opcional)
    terreno.ts        # muestreo del DEM sobre la malla triangulada y malla 3D del terreno
    capa3d.ts         # capa custom Three.js: terreno texturizado + manzanas
    tipos.ts          # tipos de Meta, Corte, Feature, Capa, relieve y terreno
  public/
    data/meta.json, cortes/NN.json, hillshade*.webp, hillshade.json, terreno.json
tests/
  test_data.py        # ahora lee web/public/data/*.json
  test_browser.py     # sirve web/out (o next dev) y prueba UI/3D/carga
scripts/
  build_data.py       # salida JSON plana
  build_context.py
```

## Code Style

TypeScript estricto, componentes funcionales con hooks, sin `any`; utilidades puras fuera de React para poder probarlas.

```ts
// lib/mercator.ts (idea)
export type Anillo = [number, number][];
export function lonLatAMercator(lon: number, lat: number): [number, number] {
  const x = (lon + 180) / 360;
  const s = Math.sin((lat * Math.PI) / 180);
  const y = 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
  return [x, y];
}
```

```tsx
// components/Mapa3D.tsx (idea)
const capa3d: maplibregl.CustomLayerInterface = {
  id: 'manzanas-3d',
  type: 'custom',
  renderingMode: '3d',
  onAdd(map, gl) { /* crear WebGLRenderer compartido y escena */ },
  render(_gl, matrix) { /* actualizar cámara/Three y renderizar escena */ },
  onRemove() { /* liberar geometrías y recursos */ },
};
```

## Testing Strategy

- **Datos (`tests/test_data.py`):** actualizar para leer `web/public/data/*.json`; conservar fidelidad de conteos/áreas/coordenadas contra la fuente, títulos, validación de ciudad/tile DEM, peso y sin referencias a la carpeta vieja `site/`.
- **Lógica TS (`npm test`):** Vitest sobre funciones puras: proyección lon/lat→Mercator, altura uniforme con exageración 0–0.5× y límites, construcción de prismas (vértices, tapas, paredes, solo tapas en 0×, misma altura y cota base), muestreo del DEM sobre los triángulos de la malla y malla del terreno 3D.
- **Navegador (`tests/test_browser.py`):** servir `web/out` por HTTP local y con Chrome headless verificar: carga inicial 1575 en vista cenital, botón 3D inclina y regresa, cambio a 1993, canvas WebGL con capa 3D activa (sin errores JS/WebGL en consola), controles de exageración de manzanas (0.10× inicial, 0× y 0.5×) y del relieve (textura/terreno cambian entre 0×, 1× y 2×), cambio de contexto con tiles OSM bloqueados → respaldo a Relieve, reproducción/pausa y título/año.
- **CI (`.github/workflows/pages.yml`):** `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `python -m unittest` y prueba de navegador antes de subir `web/out`; acciones fijadas por SHA.
- **Rendimiento manual:** medir cambio de corte 01→09 en escritorio; sin crecimiento de memoria GPU tras recorrer los 9 cortes 3 veces (revisar `renderer.info.memory` o perfil de memoria).

## Boundaries

- **Always:** datos desde `web/public/data` (sin duplicar datos dentro de componentes); liberar geometrías/materiales de Three.js al cambiar corte o desmontar; mantener atribuciones; usar `basePath` para cualquier fetch/recurso; idioma español en UI; correr tests antes de cerrar cambios.
- **Ask first:** agregar otra librería 3D/estado (deck.gl, R3F, Redux, etc.), cambiar el formato de `meta.json`/cortes, añadir alturas reales o más ciudades, introducir backend/API routes.
- **Never:** usar altura real inventada como si viniera de la fuente; requerir servidor Node en producción; romper el deploy estático de Pages; dejar recursos WebGL sin liberar; reintroducir peticiones externas obligatorias (el mapa debe abrir con datos locales y Relieve).

## Success Criteria

1. `cd web && npm run build` produce `web/out` estático y `python -m unittest discover -s tests -v` pasa (incluida fidelidad contra la fuente si `SIHCA_SOURCE` está definido).
2. En el navegador, al cargar 1575 se ve el mapa con estilo propio, relieve local y la interfaz completa; al pasar a 1993 se ven las 4,933 manzanas como bloques 3D extruidos con iluminación y perspectiva, sin errores de consola/WebGL.
3. La cámara permite inclinar/rotar/zoom; el raycast identifica una manzana al hacer hover/click y muestra capa/año.
4. Cambiar de corte reemplaza las manzanas 3D y las demás capas sin acumular objetos; recorrer los 9 cortes repetidamente no aumenta indefinidamente la memoria GPU.
5. Timeline, reproducir/pausar, botón 3D/2D, exageración vertical, contexto Relieve/Mapa base (con respaldo si fallan tiles), vista cenital inicial y estadísticas de manzanas funcionan como se describe.
6. El workflow de GitHub Pages construye Next, corre las pruebas y publica `web/out` en `https://zoroastromx2.github.io/Ciudades_capitales/` sin errores.
7. Peso razonable del sitio exportado (< 15 MB incluyendo datos actuales) y carga inicial aceptable en escritorio.

## Out of Scope (Deferred)

- Alturas reales de edificios / datos LIDAR / modelos de manzana con altura por uso de suelo.
- Hillshade dinámico con `raster-dem`/terrain tiles, recálculo DEM en cliente o sombras dinámicas complejas; el relieve 3D usa malla Three.js + variantes WebP pregeneradas.
- Tooltips por rasgo individual y colisión de etiquetas dependiente de la inclinación 3D (implementado en V4: capas vectoriales + etiquetas con colisión en zoom/moveend).
- Otras ciudades y selector de ciudad (se conserva `CIUDADES` con `AGUASCA`).
- Edición de datos, autenticación, backend, SSR/ISR o API routes.
- Satélite/ortofotos en línea y capa de actualidad (ya retiradas en V1).
- Animaciones de transición 3D entre cortes (morphing) o exportación de imágenes/video.

## Open Questions

Resueltas en revisión: altura uniforme para todas las manzanas con control de exageración vertical; V1 solo manzanas 3D + panel; retirar por completo `site/`; vista cenital inicial con botón “3D” para inclinar.
