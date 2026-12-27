# Spec Delta: Atlas histórico 3D con búsqueda y ficha de edificio (ideas de Radar Normativo MX) — V7

Status: implemented

## Objective

Aplicar al SIHCA las ideas de interacción del visor [Aguascalientes 3D de Radar Normativo MX](https://radar-normativo.com.mx/ags/) que sí encajan con un atlas histórico:

- **Buscador de lugares históricos** usando los nombres que ya existen en las etiquetas de nuestros cortes (no un geocodificador moderno).
- **Ficha al hacer clic en un edificio simulado** con sus datos ilustrativos (época, pisos, altura visual, huella) y una nota clara de que no es una construcción histórica real.
- **Diálogo de fuentes y créditos** con la misma idea de "Acerca de / Fuentes" del visor de referencia.
- Mantener la arquitectura actual: Next.js estático, MapLibre + Three.js, JSON por ciudad/corte, 5 ciudades históricas, relieve local Copernicus y publicación en GitHub Pages.

### Qué hace el visor de referencia y qué no conviene copiar

El sitio de referencia es un atlas 3D **actual** de Aguascalientes:

- Usa MapLibre GL + PMTiles (`data/base.pmtiles` ~6.3 MB, `data/edificios.pmtiles` ~40 MB), edificios y alturas de Overture/OpenStreetMap/Google Open Buildings, puntos INEGI, relieve Copernicus GLO-30 y vegetación ilustrativa.
- Tiene búsqueda (`buscar.json`), lugares emblemáticos con maquetas 3D y vistas pregrabadas, ficha de edificio (altura, huella, niveles y método de estimación), control de hora del día, PWA y modal de fuentes.
- No tiene cortes históricos, no usa manzanas del SIHCA y en el HTML/JS revisado no se encontró una capa normativa real: "Radar Normativo MX" es la marca del sitio.

No conviene importar sus tiles, edificios actuales, datos INEGI/Overture, modelos de monumentos ni su renderizador: mezclar edificios actuales con cortes de 1575–1993 sería anacrónico. Sí conviene copiar los patrones de **búsqueda, ficha al hacer clic, fuentes y navegación por lugares**, adaptados a nuestros datos históricos.

## Current Behavior

- `web/lib/edificios.ts` genera edificios simulados (semilla, `alturaParedes`, `alturaPiso`, época, cajas AABB) y `CapaManzanas3D.intersectar` solo devuelve `boolean`; al hacer clic el mapa muestra únicamente `Manzana · año`.
- El panel tiene selector de ciudad, timeline, capas, relieve/OSM, 3D/2D, exageración y reencuadre; no tiene buscador ni ficha de edificio.
- Los nombres históricos existen como etiquetas `Point` en los cortes (`etiqueta`, `layer`, `angulo`, `altura`), pero no hay índice de búsqueda.
- La atribución está en el pie, README y `THIRD_PARTY_NOTICES.md`; no hay un diálogo de fuentes dentro del mapa.

## New Behavior

### 1. Índice y buscador histórico (`buscar.json` + UI)

- Generar por ciudad un `web/public/data/<LOCALIDAD>/buscar.json` a partir de los cortes existentes (etapas de `build_data.py` o nuevo script de build):
  - Una entrada por etiqueta histórica útil: `[texto, corte, anio, layer, lon, lat, prioridad]` (o equivalente compacto), deduplicando el mismo texto/layer/corte y descartando textos vacíos o títulos.
  - Solo se usan nombres ya presentes en las fuentes del SIHCA; no se agregan lugares actuales de OSM/INEGI.
  - En los datos actuales hay ~19,000 etiquetas puntuales (≈2,500 nombres únicos por ciudad), por lo que el índice será pequeño (unos cientos de KB como máximo).
- UI de búsqueda en el panel (o cabecera del mapa):
  - Campo con etiqueta accesible `Buscar lugares, calles o barrios`, búsqueda sin distinguir mayúsculas ni acentos (`NFD` + quitar diacríticos, como la idea de `ht()` de la referencia), debounce mínimo y límite de resultados (p. ej. 12).
  - Resultados con nombre, tipo de capa y año; al elegir uno:
    - Si es de otro corte de la ciudad actual, cambiar a ese corte usando `irACorte` y esperar la carga.
    - Activar su capa si está oculta (si aplica).
    - Mover el mapa con `flyTo`/`fitBounds` al punto (lon/lat) con zoom razonable, sin romper la vista 3D si está inclinada.
    - Cerrar la lista y mantener foco accesible; si no hay resultados mostrar `Sin resultados. Prueba con otro nombre.`
  - Teclado: flechas/Enter/Escape; `aria-expanded`, `role=listbox`/`option` o equivalente; clic fuera cierra.
- Cambiar de ciudad limpia la búsqueda y recarga el índice de esa localidad.
- Pruebas: generador de `buscar.json` (dedupe, límites, fechas), Vitest de normalización/orden, navegador busca un nombre conocido (p. ej. `BARRIO DEL ENCINO` en Aguascalientes 1993), elige resultado y verifica año/capa/mapa sin errores JS.

### 2. Ficha de edificio simulado y selección

- Extender `DatosEdificios` con metadatos por edificio (una entrada por edificio, en el mismo orden que `cajas`): `indice`, `pisos`, `alturaParedes`/`alturaVisual`, `areaHuellaM2`, `epoca`/`estilo`, `techoDosAguas`, `semilla`. Los valores se calculan en `edificios.ts` mientras ya se genera cada lote, sin cambiar la geometría.
- Cambiar la selección de `CapaManzanas3D.intersectar` para devolver el índice del edificio golpeado (o `null`) usando las cajas AABB existentes; mantener un método booleano si algún caller lo necesita.
- Al hacer clic en un edificio:
  - Mostrar una ficha accesible (panel lateral/sección tipo tarjeta o `<dialog>`) con: **Edificio simulado**, ciudad, corte/año, estilo de época, pisos simulados, altura visual con la exageración actual, huella aproximada en m² y método (`simulación procedural a partir de manzana histórica`).
  - Nota visible: los datos son ilustrativos; no representan una construcción ni una altura histórica real.
  - Resaltar el edificio seleccionado con un contorno/box tenue (reutilizando `cajas`) y limpiarlo al hacer clic fuera, cambiar de corte/ciudad o apagar la capa Manzana.
  - Clic en vacío o `Escape` cierra la ficha; al cambiar corte/ciudad se cierra automáticamente.
- Mantener `Manzana · año` como texto breve de estado si no hay ficha, o reemplazarlo por la ficha; no cambiar los conteos/estadísticas de manzanas.
- Pruebas: Vitest de metadatos (un registro por edificio, valores finitos/coherentes, área > 0, estilo por época), prueba de picking por caja, y navegador que hace clic en un edificio, verifica la ficha y la cierra con Escape/clic fuera.

### 3. Diálogo "Fuentes y acerca de"

- Añadir un botón discreto en el panel (`Fuentes` / `Acerca de`) que abra un `<dialog>` o panel modal accesible con:
  - Explicación del atlas histórico y advertencia de edificios simulados.
  - Fuentes de datos: SIHCA/INEGI según corresponda, Copernicus DEM GLO-30 (ESA/DLR/Airbus), OpenStreetMap para el mapa base opcional.
  - Créditos de ideas: Tiltshift (MIT) con enlace a `THIRD_PARTY_NOTICES.md`/README.
  - Controles de mapa (arrastrar, rueda/tres dedos, botón derecho para inclinar/girar) y botón Cerrar con Escape/foco.
- Sin nuevas peticiones externas ni analytics; todo el contenido vive en el bundle estático.

### 4. Lo opcional de la referencia que se difiere

- **Lugares emblemáticos con maquetas 3D y vistas pregrabadas:** no hay modelos históricos verificados en el SIHCA; no se inventan catedrales/monumentos. Se puede añadir una lista corta de "Vista inicial" (ya existe Reencuadrar) y resultados del buscador; maquetas históricas quedarían para una fase con fuentes y modelado aprobados.
- **Reloj de hora del día / noche:** nuestro sol y sombras son fijos; añadir un control de hora solar es una mejora visual posible (V7.1) pero no es necesaria para búsqueda/ficha y no incluye luces nocturnas.
- **PWA/manifest:** se puede añadir `manifest.webmanifest` + iconos sin service worker; opcional.
- **PMTiles, edificios actuales, Overture/Google/INEGI, vegetación, agua, analytics y renderizador WebGPU:** fuera de alcance; no aportan al objetivo histórico y aumentarían peso/complejidad.

## Supuestos

1. La búsqueda es histórica y por ciudad seleccionada; no es un geocodificador de direcciones actuales ni usa datos modernos.
2. La ficha de edificio describe la simulación procedural actual; no afirma alturas, usos ni construcciones históricas reales.
3. No se importan datos, tiles, modelos ni analytics de Radar Normativo MX; solo se adoptan patrones de interacción/UI.
4. Se conservan todas las funciones V1–V6.2: 5 ciudades, 38 cortes, capas/etiquetas, relieve, OSM, 3D/2D, sombras y fachadas.

## Commands

```powershell
# Regenerar datos (incluye buscar.json por ciudad)
python scripts\build_data.py --city AGUASCA

# Frontend
cd web
npm run typecheck
npm run lint
npm test
npm run build

# Pruebas completas desde la raíz
$env:SIHCA_SOURCE = "E:\Disco D\IRIS 4.0\2026\SIHCA\EXPORT_GEO"
python -m unittest discover -s tests -v
```

## Project Structure

```text
scripts/build_data.py          # genera buscar.json por ciudad desde etiquetas de los cortes
web/lib/busqueda.ts            # normalización, puntaje y filtro de resultados (puro)
web/lib/busqueda.test.ts
web/components/BuscadorHistorico.tsx # campo, lista accesible y selección
web/lib/edificios.ts           # metadatos por edificio (pisos, altura, área, estilo)
web/lib/capa3d.ts              # picking por índice de edificio y resaltado
web/components/Mapa3D.tsx      # callback de selección con índice y enfoque de búsqueda
web/components/PanelCortes.tsx # integra buscador y botón Fuentes
web/components/FichaEdificio.tsx # ficha flotante del edificio simulado (renderizada en page.tsx sobre el mapa)
web/components/DialogoFuentes.tsx # diálogo modal de fuentes y créditos
web/app/manifest.ts            # manifest PWA instalable (sin service worker)
web/app/icon.png, web/public/iconos/* # iconos PWA 192/512 y maskable
web/app/globals.css            # estilos de ficha, buscador y diálogo
tests/test_data.py             # valida buscar.json por ciudad
tests/test_browser.py          # búsqueda, ficha, cierre, fuentes y manifest PWA
```

## Testing Strategy

- **Vitest:** normalización de acentos/mayúsculas, orden y límite de resultados, dedupe; metadatos de edificios (un registro por edificio, área/pisos finitos) y cajas de selección.
- **Datos:** `buscar.json` existe por ciudad, sin textos vacíos, con corte/año/lon/lat válidos y sin depender de fuente externa.
- **Navegador:** buscar un nombre histórico, elegir resultado, verificar cambio de corte/año, capa activa y enfoque; clic en edificio muestra ficha y Escape/clic vacío la cierran; botón Fuentes abre/cierra por teclado; comprobar en móvil que la ficha no tapa controles; manifest PWA e iconos accesibles; sin errores JS y sin peticiones nuevas fuera del sitio (OSM bloqueado).
- **Manual:** revisar búsqueda con acentos, un nombre repetido en varios cortes, ciudad sin resultados y clic sobre edificio en 2D y 3D.

## Boundaries

- **Always:** mantener el sitio estático sin nuevas claves/servicios; usar solo etiquetas existentes para buscar; marcar los edificios como simulados; preservar accesibilidad por teclado y el pie de créditos; ejecutar build/typecheck/lint/Vitest/unittest antes de commit.
- **Ask first:** agregar una dependencia; introducir datos OSM/INEGI/Overture actuales; crear maquetas de monumentos o vistas pregrabadas; añadir analytics o PWA offline; cambiar el esquema de cortes/estadísticas.
- **Never:** presentar edificios simulados o resultados de búsqueda como levantamiento histórico exacto; copiar tiles/código de Radar Normativo MX sin licencia; romper el render 3D, el relieve o el fallback sin WebGL.

## Success Criteria

1. El buscador encuentra etiquetas históricas sin distinguir acentos/mayúsculas, cambia al corte correcto y mueve el mapa; muestra un estado claro sin resultados.
2. Al hacer clic en un edificio simulado aparece una ficha accesible con sus datos ilustrativos y se puede cerrar; el resaltado no deja estado pegado al cambiar corte/ciudad.
3. El diálogo de fuentes muestra créditos y advertencias sin peticiones externas y se abre/cierra por teclado.
4. No se añaden datos actuales ni dependencias; todas las pruebas y el despliegue de Pages siguen pasando.

## Decisiones aprobadas

1. Buscador solo de la ciudad activa (el índice se recarga y la consulta se limpia al cambiar de ciudad).
2. Ficha del edificio como panel flotante sobre el mapa.
3. Control de hora del día (sol/sombras) diferido a V7.1; no se incluye en V7.
4. PWA: se añade manifest e iconos ahora, sin service worker, caché offline ni peticiones adicionales.
