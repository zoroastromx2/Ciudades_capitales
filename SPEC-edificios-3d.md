# Spec Delta: Edificios simulados en 3D y relieve — V6

Status: implemented (V6: edificios simulados por época y relieve 257×257; V6.1: sombras solares, bruma y fachadas con ventanas procedurales)

## Objective

Acercar la vista 3D del SIHCA a la calidad visual de [Tampico 3D](https://manuelrdz16.github.io/tampico-3d/) sin dejar de ser un atlas histórico estático:

- Reemplazar los prismas grises uniformes de las manzanas por **edificios simulados proceduralmente** dentro de cada manzana histórica (`layer 012`), con volúmenes, alturas, tejados, colores y fachadas variadas.
- Mantener la honestidad del dato: los edificios son **ilustrativos**, no footprints ni alturas históricas reales. Los conteos y superficies de manzana no cambian.
- Mejorar la escena 3D (iluminación solar, sombras, cielo/bruma, terreno más fino) y **analizar/decidir la fuente de relieve** (Copernicus GLO-30 local vs servicio en línea).
- Conservar las 5 ciudades, 30 cortes, línea de tiempo, reproducción, capas, etiquetas, relieve, mapa base OSM opcional, export estático a GitHub Pages y accesibilidad actuales.

## Current Behavior

- `web/lib/prismas.ts` extruye cada manzana (`layer 012`) como un solo prisma gris `#737373` con altura uniforme `150 m × exageración` (slider 0–0.5×, default 0.10×).
- `web/lib/terreno.ts` usa una malla de 129×129 elevaciones; `scripts/build_context.py` descarga Copernicus DEM GLO-30 (COG GeoTIFF de AWS S3, sin API key), arma mosaicos cuando hace falta y pregenera `hillshade*.webp` y `terreno.json`.
- La capa custom Three.js de MapLibre (`web/lib/capa3d.ts`) usa luz ambiental + direccional simple, sin sombras, cielo ni bruma. El peso total de `web/public` es ~31.6 MB.
- Tampico 3D usa MapLibre + Three.js con cámara real, sol/sombras/cielo/bruma, fachadas procedurales y ~266,731 edificios reales (huellas de OSM/Overture/Google Open Buildings 2.5D Temporal, alturas OSM + satélite + supuestas). Su relieve también parte de Copernicus DEM GLO-30, acondicionado y publicado como `relieve.pmtiles` terrarium z8–12; Tilezen/AWS Terrain Tiles se usó solo para calibrar con LiDAR del INEGI.

La diferencia clave con Tampico es que SIHCA no tiene huellas ni alturas de edificios históricos: solo tiene manzanas por corte.

## New Behavior

### 1. Edificios simulados (`web/lib/edificios.ts`)

- **Ámbito:** solo `layer 012` (Manzana). Las demás capas vectoriales, etiquetas y sus reglas de drapeado no cambian. Si `capa-012` se desactiva, desaparecen todos los edificios simulados.
- **Determinismo:** la geometría se genera con una semilla estable derivada de `localidad + corte + num_id/índice` del feature. El mismo corte produce siempre los mismos edificios y alturas; no hay `Math.random()`.
- **Partición de la manzana:**
  - Limpiar anillos, descartar geometrías degeneradas y respetar huecos (`Polygon`/`MultiPolygon`).
  - Dividir cada manzana en 1–N lotes (N acotado, p. ej. 1–6) con cortes deterministas a lo largo de su eje principal, según área/perímetro; aplicar un retranqueo/separación interior de ~0.6–1.5 m para calles/patios.
  - Cada huella simulada debe quedar estrictamente dentro del polígono de la manzana, sin traslaparse entre sí ni salirse en manzanas cóncavas; si la partición falla, usar una sola huella interior o descartar la manzana degenerada (nunca generar geometría fuera del polígono).
  - Usar `ShapeUtils.triangulateShape` para cubiertas y generar paredes con normales hacia afuera, reutilizando el enfoque actual de `prismas.ts`.
- **Alturas:**
  - Pisos simulados según el año del corte: 1–2 en cortes pre-1900, 1–4 en 1900–1970 y 2–8 en 1970–1993; el tamaño de la huella y la semilla modulan el número de pisos. Sin edificios icónicos ni alturas que pretendan representar construcciones reales.
  - Altura de piso visual ~3 m. El slider **Exageración 3D** conserva rango 0–0.5× y default 0.10×, pero se recalibra: `factor = exageración / 0.10` (0.10× = escala 1×; 0.50× = 5×). En 0× solo cubiertas planas sin paredes, igual que hoy.
  - Cuando el relieve está activo, cada edificio toma su cota base de la elevación más alta de su huella (muestreo 5×5 con la misma triangulación que `muestrearElevacion`), con un margen mínimo, para que el terreno no corte muros ni techos en pendientes; la cimentación baja hasta la cota más baja de la huella para no flotar. Con Mapa base o relieve 0× la base es 0. El terreno se renderiza en una pasada previa y se limpia su profundidad antes de dibujar edificios, capas y sombras. La proyección de la capa se rebasa al origen local de la ciudad (en CPU, float64) antes de pasarla a la GPU para evitar errores de profundidad en float32 al desplazar la cámara.
- **Aspecto:**
  - Paleta de tonos tierra/neutros (crema, ocre, terracota, gris cálido, rosa apagado) asignada por semilla; tejados un tono más oscuro. Se retira el gris uniforme `#737373` para `012` (queda como referencia de UI si se necesita, pero la muestra de capa y los edificios usan la paleta nueva).
  - Variación de tejados: planos y, en huellas pequeñas de 1–2 pisos, tejados sencillos a dos aguas cuando la forma lo permita.
  - Fachadas con detalle procedural ligero (bandas de ventanas/puertas) mediante atributos de pared y shader, sin texturas externas; las ventanas son dibujo, no dato.
  - Fusionar toda la geometría del corte en pocos `BufferGeometry` (idealmente uno por material/tejado) y liberar recursos con `dispose()` al cambiar corte/ciudad.
- **Rendimiento y límites:**
  - Objetivo en el corte más pesado (Saltillo 1993, 6,230 manzanas): ≤ 25,000 edificios simulados y ≤ 400,000 triángulos; generación en navegador de escritorio < 1 s.
  - En pantallas táctiles/móviles reducir detalle (menos lotes por manzana, sin sombras si el renderer es limitado) manteniendo la misma semilla y silueta general.
- **Interacción:** hover/click sigue usando `Raycaster` y muestra `Manzana · año`; las estadísticas del panel siguen siendo conteo/área de manzanas. No se agregan datos de población ni alturas reales.

### 2. Escena 3D y calidad visual

- Iluminación ambiental + direccional cálida con sol del noroeste, mapa de sombras PCF acotado (1024 px, actualizado solo al mover datos/cámara) que los edificios proyectan y reciben; el terreno recibe sombra con una capa `ShadowMaterial`.
- Bruma/atmósfera ligera en el mapa (gradiente CSS sobre el lienzo) y fondo cálido.
- Fachadas con ventanas procedurales mediante shader sobre `MeshLambertMaterial` (sin texturas externas); las cubiertas quedan lisas.
- Mantener WebGL fallback, botón 3D/2D, reencuadre, etiquetas DOM y drapeado existentes.
- Pie/atribuciones: añadir “Edificios: simulación ilustrativa a partir de manzanas históricas”.

### 3. Relieve y análisis de servicio Copernicus

**Hallazgo:** el sitio ya usa Copernicus DEM GLO-30, la misma fuente base que Tampico 3D, descargada en build desde el bucket público de Copernicus en AWS (`copernicus-dem-30m.s3.amazonaws.com`) y convertida a archivos locales. No hay llamadas de relieve en tiempo de ejecución.

| Opción | Cuándo se usa | Ventajas | Límites / riesgos | Decisión V6 |
|---|---|---|---|---|
| **Copernicus DEM GLO-30 vía S3 (actual)** | Build (Python) | Gratuito, sin API key, estable, mismo dato que Tampico, sitio 100% estático/offline, control de recorte y exageración | 30 m, es DSM (incluye techos/árboles), hay que regenerar al añadir ciudad | **Mantener**; subir resolución de malla |
| Copernicus Data Space Ecosystem (STAC/API/COG) | Build o runtime | Catálogo oficial, COGs | Requiere autenticación/cuotas; entrega DEM crudo, no teselas `raster-dem`; en runtime añade CORS, latencia y fallos | Solo build si se automatiza catálogo; no runtime |
| Tilezen / AWS Terrain Tiles (terrarium) | Runtime o calibración | Teselas listas z0–15; en México puede traer LiDAR INEGI por hojas | Modelo heterogéneo (SRTM donde no hay LiDAR), dependencia externa, encaje complejo con la malla/drapeado custom | No runtime; solo calibración/referencia futura |
| MapTiler / Mapbox Terrain | Runtime | Terraformación y calidad gestionadas | API key/cuota, dependencia externa, no offline | Descartado |
| PMTiles terrarium propio desde GLO-30 (estilo Tampico) | Build + runtime local | Relieve continuo multizoom, hillshade en MapLibre, sin servicios | Más pipeline y peso; duplicaría la malla Three.js actual | Diferido; evaluar si se necesita zoom continuo |

- **Recomendación:** conservar Copernicus DEM GLO-30 local en build y **no** depender de un servicio en tiempo de ejecución para el relieve. Es suficiente para el contexto topográfico regional y es exactamente la base del referente. GLO-30 es un DSM: no debe presentarse como suelo desnudo ni usarse para inundaciones.
- Mejora V6: aumentar la malla de `terreno.json` de 129×129 a **257×257** (por ciudad, `--grid` configurable en `build_context.py`), manteniendo hillshade WebP y el muestreo por triángulos; esto da relieve 3D más fino sin cambiar la fuente ni agregar peticiones externas. El acondicionado tipo Tampico (restar sesgo de techos/árboles con WorldCover/LiDAR) se deja diferido por requerir datos auxiliares y no ser uniforme en las 5 ciudades.
- Mantener la atribución de Copernicus GLO-30 (DLR/Airbus/UE/ESA) en el pie y documentación.

## Supuestos

1. “Simular edificios” significa volúmenes procedurales a partir de las manzanas históricas; no se mezclan huellas modernas de OSM/Overture/Google en cortes de 1575–1993.
2. El sitio sigue siendo estático en GitHub Pages, sin servidor ni API keys; el relieve se pregenera en build.
3. Las reglas de `SPEC-manzanas-3d.md` sobre altura uniforme y color gris quedan reemplazadas solo para `layer 012` por este delta; el resto de las especificaciones V1–V5 sigue vigente.
4. La exageración 3D mantiene su rango 0–0.5× y default 0.10×; 0.10× pasa a ser la escala base de los edificios simulados (1 piso ≈ 3 m).
5. El objetivo visual es la calidad de escena 3D de Tampico (volúmenes, luz, sombras, atmósfera), no sus funciones de agua, tráfico, monumentos, búsqueda o recorridos.
6. Escritorio primero; móvil con degradación de detalle.

## Tech Stack

Sin dependencias nuevas obligatorias: Next.js/React/TypeScript, MapLibre GL JS, Three.js, Python (`numpy`, `rasterio`, `Pillow`) y `unittest`/Vitest/Chrome headless existentes. Si la partición de polígonos necesita una librería de clipping robusta, se propone primero evaluarla y pedir aprobación antes de agregarla.

## Commands

```powershell
# Datos ya existentes (sin cambios de formato salvo malla de terreno)
python scripts\build_context.py --out web\public\data\AGUASCA --cache "%TEMP%\sihca_contexto" --grid 257

# Frontend
cd web
npm run typecheck
npm run lint
npm test
npm run build

# Desde la raíz, con web\out construido
python -m unittest discover -s tests -v
```

## Project Structure

```text
web/lib/
  edificios.ts             # nuevo: generador determinista de edificios simulados + geometría/atributos
  edificios.test.ts        # pruebas Vitest de huellas, alturas, determinismo y límites
  capa3d.ts                # materiales, selección por cajas, dispose
  terreno.ts               # sin cambio de algoritmo; malla 257×257
web/components/
  Mapa3D.tsx               # pasa opciones de calidad, dataset de conteos para pruebas
  PanelCortes.tsx          # muestra de capa 012 y nota de simulación
scripts/
  build_context.py         # --grid (default 257)
tests/
  test_data.py             # ajusta dimensiones del terreno
  test_browser.py          # edificios visibles, toggle de capa, timeline, sin errores
SPEC-edificios-3d.md       # este delta
```

## Code Style

Mantener TypeScript estricto, funciones puras testeables y el estilo actual (nombres en español, sin clases innecesarias):

```ts
export interface OpcionesEdificios {
  origen: LonLat;
  exageracion: number;
  elevacionBase?: (lon: number, lat: number) => number;
}

export function construirEdificiosSimulados(
  features: Feature[],
  opciones: OpcionesEdificios,
  semilla: string,
): DatosEdificios { /* ... */ }
```

- Sin `Math.random()`; usar hash determinista.
- Comentarios solo para decisiones no obvias; validar y descartar geometrías inválidas sin lanzar en producción.
- Mantener los componentes actuales y sus patrones de props/estado; no introducir un estado global nuevo.

## Testing Strategy

- **Vitest (`edificios.test.ts`):** determinismo con misma semilla; huellas dentro del polígono y sin solapes entre lotes; manejo de huecos/MultiPolygon/degenerados; rangos de pisos por año; exageración 0 solo cubiertas; base siguiendo el DEM; límites de conteo/triángulos en un conjunto sintético grande.
- **Vitest existentes:** actualizar las pruebas que asumían altura uniforme/color gris.
- **Datos (`test_data.py`):** `terreno.json` 257×257 por ciudad, rangos y bounds; peso total de `web/public` < 40 MB; hillshade y fuentes sin cambios.
- **Navegador (`test_browser.py`):** comprobar que `mapa.dataset.edificios` > 0 y crece con el corte; toggle de `capa-012` oculta/muestra edificios; cambio de corte/ciudad y reproducción sin errores JS; relieve/mapa base/WebGL fallback siguen funcionando; sin peticiones de relieve externas (bloquear URLs fuera del sitio salvo OSM).
- **Manual:** revisar capturas en 3D de al menos Aguascalientes 1993 y Saltillo 1993; verificar que no hay edificios fuera de manzanas ni parpadeo; recorrer todos los cortes dos veces sin crecimiento de memoria evidente.

## Boundaries

- **Always:** mantener el sitio 100% estático y sin claves; conservar las 5 ciudades, controles y accesibilidad; marcar los edificios como simulación; ejecutar build/typecheck/lint/Vitest/unittest antes de commit; liberar geometrías/materiales al cambiar corte; mantener atribución de Copernicus.
- **Ask first:** agregar una dependencia de clipping/PMTiles; cambiar el esquema de `meta.json`/JSON de cortes o las estadísticas; usar un servicio de relieve en runtime; cambiar la semántica del slider de exageración más allá de la calibración descrita.
- **Never:** presentar edificios o alturas simuladas como datos históricos reales; mezclar huellas modernas en cortes históricos; introducir API keys o peticiones externas obligatorias; romper el fallback sin WebGL o el mapa base OSM opcional; eliminar pruebas existentes para “hacer pasar” el cambio.

## Success Criteria

1. En las 5 ciudades y todos sus cortes, `layer 012` se dibuja como conjuntos de edificios simulados (varios por manzana cuando aplica), deterministas, dentro de la manzana, con alturas/colores/tejados variados; 0× deja solo cubiertas planas.
2. El corte más pesado (Saltillo 1993) genera ≤ 25,000 edificios y ≤ 400,000 triángulos; cambiar corte/ciudad libera geometrías sin errores y la UI sigue respondiendo.
3. La escena 3D incluye iluminación solar con sombras, cielo/bruma y fachadas procedurales; se ve claramente como volumen construido y no como polígonos grises uniformes.
4. `terreno.json` pasa a 257×257 y el relieve sigue siendo local desde Copernicus GLO-30; no hay peticiones de relieve en runtime; atribución visible.
5. Se conservan sin regresión menú de 5 ciudades, timeline/play, capas/etiquetas drapeadas, relieve, OSM fallback, reencuadre, 3D/2D y aviso sin WebGL.
6. `npm run build`, `typecheck`, `lint`, Vitest y las pruebas Python (incluidas las de navegador) pasan; GitHub Actions publica correctamente en Pages.

## Out of Scope (Deferred)

- Huellas/alturas reales de edificios históricos (no existe la fuente; requeriría investigación y levantamiento por época).
- Agua 3D con olas/reflejos, monumentos modelados, modo conducir, recorridos, buscador, tiendas y ciclo día/noche como en Tampico.
- Servicio de relieve en línea (Copernicus Data Space/MapTiler/Tilezen en runtime) y empaquetado PMTiles de relieve/edificios; se reevalúa si crece el área o se necesita zoom multinivel.
- Acondicionado del DEM con WorldCover/LiDAR para quitar techos/árboles en todas las ciudades.
- Edificios reales modernos superpuestos a modo comparativo (podría ser otro delta con control explícito).

## Decisiones aprobadas

1. Edificios procedurales deterministas a partir de las manzanas históricas, sin huellas modernas.
2. Estilos y alturas simuladas crecientes por época: colonial 1–2 pisos, tradicional 1–4, moderno 2–6 y contemporáneo 2–8.
3. Reemplazo directo de los bloques grises por edificios simulados (sin selector Bloques/Edificios).
4. Primera versión ligera: volúmenes variados, paleta/tejados y estilos por época; sombras, cielo/bruma y ventanas procedurales quedan para V6.1.
5. Copernicus DEM GLO-30 en build con malla 257×257 y sin servicio de relieve en runtime; PMTiles y acondicionado tipo Tampico quedan diferidos.
