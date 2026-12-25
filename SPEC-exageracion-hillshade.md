# Spec Delta: Exageración 3D 0–0.5×, exageración del relief y opciones de alturas — V3

Status: implemented

## Objective

Ajustar la exageración vertical de las manzanas 3D al rango **0×–0.5×** (inicio en **0.10×**) y dar al **relieve** su propia exageración de altura ajustable en 5 niveles discretos (`0×, 0.5×, 1×, 1.5×, 2×`), mostrando además las **alturas reales de las montañas** como terreno 3D extruido a partir del DEM de Copernicus.

- **Usuario:** investigador/urbanista que quiere controlar con más finura el volumen de las manzanas y la intensidad del relieve sin tocar el código, y ver el relieve montañoso en 3D.
- **Entrega:** actualización de la app `web/` (Next.js + React + TypeScript + MapLibre + Three.js) y del pipeline `scripts/build_context.py`, publicada en GitHub Pages.
- **Base:** este delta modifica `SPEC-manzanas-3d.md` (V2 ya implementada); todo lo no mencionado aquí se conserva.

## Current Behavior

- `web/lib/mercator.ts` define `EXAGERACION_MIN = 0.3`, `EXAGERACION_MAX = 1.5`, `EXAGERACION_DEFECTO = 0.6` y `ALTURA_UNIFORME_M = 150`; todas las manzanas tienen la misma altura `150 m × exageración` (por defecto 90 m).
- El panel muestra un slider **Exageración 3D** de 0.3× a 1.5× con formato de un decimal.
- El hillshade es una sola imagen `hillshade.webp` pregenerada por `scripts/build_context.py` con `exag = 4.0` fijo (`web/public/data/hillshade.json` con `url`, `bounds`, `fuente`); no hay control de exageración del relieve en la UI.

## New Behavior

### 1. Exageración 3D de manzanas: 0×–0.5×

- Slider **Exageración 3D**: `min = 0`, `max = 0.5`, `step = 0.05`; valor por defecto `0.10×` (mostrar con dos decimales, p. ej. `0.10×`).
- Altura uniforme de todas las manzanas: `altura_m = ALTURA_UNIFORME_M (150 m) × exageración` → rango visual 0–75 m; por defecto 15 m.
- En `exageración = 0`: todas las manzanas son tapas planas a `z = 0`; no se generan paredes laterales (evita caras de área cero y z-fighting). La geometría sigue siendo seleccionable con hover/click.
- `limitarExageracion` acota fuera de rango: valores `< 0` → `0`, `> 0.5` → `0.5`; `NaN` → valor por defecto.
- Actualizar pruebas Vitest en los límites `0`, `0.05`, `0.25`, `0.5`, negativos y mayores a 0.5, y la prueba de navegador (`valor-exageracion` inicial `0.25×`, cambio a `0.5×` y `0×`).

### 2. Exageración de altura del hillshade

- Nuevo control en **Contexto**: **Exageración del relieve**, independiente del de manzanas, con 5 niveles discretos `0×, 0.5×, 1×, 1.5×, 2×` (`step = 0.5`, default `1×`; `1×` equivale al `exag = 4.0` actual del generador).
- Como el sitio es estático, el build pregenera variantes del hillshade para los factores `0.5×, 1×, 1.5×, 2×` (`0×` = sin relieve, fondo plano):
  - `scripts/build_context.py`: parámetro `--factores 0.5,1,1.5,2` (default) y `--exag-base 4.0`; reutiliza `hillshade.webp` para `1×` y genera `hillshade-0.5.webp`, `hillshade-1.5.webp`, `hillshade-2.webp`; `hillshade.json` pasa a `{fuente, bounds, variantes: [{factor, url}, ...]}` con una entrada `factor: 0, url: null`.
  - `1×` debe ser visualmente idéntico (o equivalente) al hillshade actual; las demás variantes usan el mismo DEM y recorte con `exag = 4.0 × factor`.
  - El control aplica simultáneamente la textura hillshade elegida y la escala vertical del terreno 3D; si **Relieve** está apagado o el factor es `0×`, no se dibuja relieve (fondo plano) y las manzanas quedan a `z = 0`.
- **Montañas 3D (`terreno.json`)**: `scripts/build_context.py` genera además `terreno.json` con una malla de elevaciones del DEM (grilla ~129×129, metros enteros, bounds del hillshade, `elevacionBase` = cota en el centro del mapa).
  - `web/lib/terreno.ts` muestrea el DEM con la misma triangulación de la malla y construye un `BufferGeometry` de terreno en metros locales (z = elevación - `elevacionBase`), texturizado con la variante hillshade activa.
  - El terreno se dibuja en la misma escena Three.js que las manzanas (debajo, con profundidad); su escala z es el factor de exageración del relieve. La vista cenital se ve igual que el hillshade actual; al pulsar **3D**, las montañas se levantan con su altura real escalada.
  - Cada manzana toma su cota base del DEM en su centro (interpolación sobre los triángulos de la malla × factor de relieve) para quedar apoyada sobre el terreno; cuando se muestra **Mapa base** (plano) o relieve a `0×`, la cota base vuelve a 0.
  - En `0×` se oculta el terreno 3D y la imagen de relieve; las manzanas se ven planas a `z = 0`.
- Tamaño esperado: ~240 KB por variante WebP extra + ~100 KB de `terreno.json`; `web/public` debe seguir por debajo de 8 MB.
- Pruebas: `tests/test_data.py` valida variantes del JSON, `terreno.json` (grilla, rangos de elevación, bounds) y peso total; Vitest prueba el muestreo sobre los triángulos de la malla y la geometría del terreno; `tests/test_browser.py` cambia la exageración del relieve (0×, 1×, 2×) y verifica que la textura/terreno activo cambie y que no haya errores.

### 3. Opciones de información de alturas para 3D (para decidir siguiente etapa)

| Información | Qué codificaría la altura | Fuente / disponibilidad | Notas |
|---|---|---|---|
| **Antigüedad de la manzana** | Año de primera aparición (1575–1993) o periodo de crecimiento; se puede combinar con color por año | Ya está en los 9 cortes del repo; no requiere descarga | La opción más barata y alineada con el objetivo histórico; se puede animar el crecimiento acumulado |
| **Población o viviendas por manzana/AGEB** | Densidad de población o viviendas; mapa de prismas 3D | INEGI Censo 2020 / SCINCE por AGEB y manzana | Requiere unir datos tabulares por clave geoestadística; buena para contraste social |
| **Alturas reales de edificios** | Niveles/altura de cada edificio (no manzana) | OSM `building:levels`/`height` (cobertura irregular en México), GHSL `GHS-BUILT-H` (~100 m, grueso), LiDAR/INEGI o catastro municipal si existe | Más realista pero heterogéneo; modelar edificios individuales incrementa mucho la geometría |
| **Elevación del terreno por manzana** | Elevar cada prisma a la cota media del DEM y conservar relieve | Copernicus DEM ya descargado por `build_context.py` | Bajo esfuerzo; da contexto topográfico real al 3D |
| **Uso de suelo / intensidad constructiva** | Altura según niveles permitidos, COS/CUS o giro | Plan de Desarrollo Urbano / código urbano municipal | Requiere conseguir y georreferenciar el plano normativo |
| **Actividad económica / equipamientos** | Altura o color por número de unidades económicas o servicios | INEGI DENUE (puntos) agregado a manzana/AGEB | Buen contraste económico; requiere descarga y agregación |
| **Riesgo / inundación / plusvalía** | Altura o color por indicador | Mapas de riesgo municipales, valores catastrales | Depende de datos disponibles y sensibles a la calidad de la fuente |

Decisión de la revisión: para esta etapa se elige **mostrar alturas de montañas** mediante el terreno 3D derivado del DEM de Copernicus (`terreno.json` + malla Three.js descrita arriba). Las demás opciones (antigüedad de manzana, población/vivienda, alturas de edificios, uso de suelo, etc.) quedan documentadas para fases posteriores.

## Supuestos

1. La exageración de manzanas inicia en 0× y llega a 0.5×; valor por defecto 0.10×.
2. La exageración del relieve es un control independiente (no comparte valor con la de manzanas), 5 niveles discretos 0×–2×, default 1×.
3. Las variantes del hillshade son discretas (5 niveles) para mantener el sitio estático; no hay recálculo DEM en el navegador.
4. `ALTURA_UNIFORME_M = 150 m` se mantiene; solo cambia el rango de exageración.
5. Las alturas de montañas usan el DEM Copernicus ya descargado (sin fuentes externas nuevas); la altura de las manzanas sigue siendo uniforme y visual.

## Tech Stack

Sin dependencias nuevas: Next.js/React/TypeScript, MapLibre GL JS, Three.js, Python (`numpy`, `rasterio`, `Pillow`) para las variantes WebP. `npm run build` y export estático a GitHub Pages sin cambios.

## Commands

```powershell
# Regenerar variantes de hillshade (después de meta.json)
python scripts\build_context.py --out web\public\data --cache "%TEMP%\sihca_contexto"

# Frontend
cd web
npm run build
npm run typecheck
npm run lint
npm test

# Pruebas Python (con web\out construido)
cd ..
python -m unittest discover -s tests -v
```

## Project Structure (cambios)

```text
scripts/build_context.py     genera hillshade-*.webp, hillshade.json y terreno.json
web/lib/mercator.ts          EXAGERACION_MIN=0, MAX=0.5, DEFECTO=0.10; altura uniforme 150 m
web/lib/prismas.ts           en altura 0 solo tapas; cota base opcional según terreno
web/lib/terreno.ts           muestreo del DEM sobre los triángulos de la malla y malla 3D del terreno
web/lib/capa3d.ts            escena Three con terreno texturizado + manzanas
web/components/PanelCortes.tsx  slider manzanas 0–0.5 step 0.05 + control Exageración del relieve
web/components/Mapa3D.tsx    actualiza textura/terreno y cota de manzanas según relieve
web/public/data/hillshade*.webp, hillshade.json, terreno.json
tests/test_data.py, tests/test_browser.py, web/lib/*.test.ts
```

## Testing Strategy

- **Vitest:** límites de `limitarExageracion` (0, 0.05, 0.10, 0.5, fuera de rango), altura uniforme `150 × factor`, prisma con altura 0 (solo tapas, sin paredes), prisma con 0.5 (75 m); muestreo del terreno con los triángulos de la malla (bordes, centro y diagonal) y geometría de malla (vértices/índices/UVs).
- **Python datos:** `hillshade.json` contiene `variantes` (0, 0.5, 1, 1.5, 2) con las 4 imágenes esperadas; `terreno.json` tiene grilla, bounds, `elevacionBase` y rango de elevaciones coherente; peso total de `web/public` < 8 MB; fidelidad de manzanas sin cambios.
- **Navegador:** `Exageración 3D` inicia en 0.10×, acepta 0× y 0.5×; `Exageración del relieve` cambia la variante activa y la altura del terreno (0× oculta relieve, 2× lo levanta) sin errores JS; 3D/2D, timeline, respaldo de Mapa base y reproducción siguen pasando.

## Boundaries

- **Always:** mantener el sitio estático/offline para datos base; altura uniforme en todas las manzanas; liberar/actualizar fuentes de imagen sin fugas; actualizar tests y `SPEC-manzanas-3d.md` al implementar.
- **Ask first:** agregar dependencias o un motor de hillshade dinámico (terrain tiles/raster-dem), cambiar la altura uniforme base, agregar una fuente externa de alturas.
- **Never:** simular alturas reales sin decirlo; romper el export estático de Pages; dejar variantes huérfanas o sin validar en tests.

## Success Criteria

1. El slider **Exageración 3D** va de 0× a 0.5× (step 0.05, default 0.10×) y la altura de las manzanas es 150 m × valor; en 0× se ven tapas planas sin errores.
2. El control **Exageración del relieve** permite 0×, 0.5×, 1×, 1.5× y 2×; cambia la textura de relieve activa y la altura del terreno 3D (montañas) y 1× reproduce el aspecto de relieve actual.
3. En vista 3D las montañas del DEM se levantan y las manzanas quedan apoyadas sobre el terreno; en vista cenital el aspecto es equivalente al hillshade.
4. `npm run build`, `typecheck`, `lint`, Vitest y las pruebas Python (incluida navegador) pasan; `web/public` sigue < 8 MB; Pages despliega correctamente.

## Out of Scope (Deferred)

- Hillshade dinámico con `raster-dem`/terrain tiles de MapLibre o recálculo DEM en cliente (se usa malla Three.js + variantes WebP).
- Sombras dinámicas complejas, oclusión ambiental o texturas PBR sobre el terreno.
- Alturas reales de edificios, población/vivienda, uso de suelo, riesgo o plusvalía: solo se documentan como opciones; se implementarán si se aprueba una fuente.

## Open Questions

Resueltas en revisión: Exageración 3D inicia en 0.10×; exageración del relieve independiente; 5 niveles discretos; para alturas adicionales se elige mostrar montañas 3D con el DEM de Copernicus.
