# Spec Delta: animación de agua en rasgos hidrográficos

Status: implemented

## Objetivo

Dar una animación sutil a los rasgos de agua visibles (ríos, arroyos, canales, cuerpos de agua, presas/diques, etc.) para simular que el agua corre, manteniendo el sitio estático, el rendimiento y la estética actuales. El usuario quiere que, al ver el mapa (2D o 3D), las líneas de agua tengan un movimiento continuo a lo largo de su cauce y los cuerpos de agua un brillo/oleaje suave, sin distraer de las etiquetas ni de los edificios.

Decisiones aprobadas:

1. La animación está siempre activa cuando la capa de agua está visible, sin control de usuario nuevo.
2. Solo se anima el mapa principal; los mapas de la vista dividida quedan estáticos.
3. Estilo de corriente por trazos/brillo desplazándose a lo largo de la línea y ondas suaves en los polígonos.
4. Las capas de puntos de agua (`Río`, `Presa`, `Estanque`, etc.) se quedan estáticas.

## Current Behavior

- Las capas históricas visibles se dibujan en `web/lib/capasVectoriales.ts` (`construirCapasVectoriales`) y se suben a Three.js en `web/lib/capa3d.ts` (`CapaManzanas3D`).
- Los polígonos se dibujan en `rellenosMesh` (`MeshBasicMaterial`, `vertexColors`, `opacity: 0.55`, `depthWrite: false`) y las líneas en `lineasMesh` (`LineBasicMaterial`, `vertexColors`, `opacity: 0.9`, `depthWrite: false`), con el drapeado del terreno ya existente (`DESPLAZAMIENTO_LLENADO_M`, `DESPLAZAMIENTO_LINEA_M`).
- Colores de agua actuales (`web/lib/capas.ts`, color de capa `"5"`): relleno `#63a4c9`, borde/línea `#2f76a0`. En el tema oscuro se aplican los mismos colores de vértice; el fondo y el terreno cambian de tema.
- En los datos actuales las geometrías de agua están en:
  - layer `100` (`Cuerpos de agua`, color `"5"`): `LineString` (cauces/ríos/canales, p. ej. 113 líneas en AGUASCA 1993, 149 en SALTILLO 1993) y algunos `Polygon` (cuerpos/estanques);
  - layer `222` (`Dique`, color `"5"`): `Polygon` (AGUASCA).
  - Las capas `101 Río`, `102 Arroyo`, `105 Manantial`, `112 Golfo`, `113 Bahía`, `115 Ría`, `220 Presa`, `221 Canal`, `224 Estanque`, `225 Pozo`, `22A Planta potabilizadora` y `230 Canal de desagüe` son actualmente **Points** (etiquetas), no geometrías de agua; no hay una forma que animar en ellas.
- `CapaManzanas3D.render` se ejecuta cuando MapLibre repinta; no existe un bucle de animación ni un uniform de tiempo. `CapaManzanas3D.setDatos` ya usa `prefers-reduced-motion` para desactivar la transición de edificios.
- El vectorial se reconstruye al cambiar de ciudad, corte, capas visibles, relieve, exageración o tema; `VistaDividida` usa la misma clase `CapaManzanas3D` y el mismo constructor vectorial.

## New Behavior

### 1. Identificación de agua

- Se consideran rasgos de agua las geometrías (`LineString`, `MultiLineString`, `Polygon`, `MultiPolygon`) de capas visibles cuya `CapaMeta.color` sea `"5"` (actualmente `100` y `222`), usando la misma paleta y reglas de visibilidad existentes.
- Las capas de puntos de agua (`101`, `102`, etc.) no cambian: siguen siendo etiquetas estáticas.
- Si una capa de agua está apagada, no hay petición de animación ni coste de render por ella.

### 2. Animación de líneas de agua

- Cada `LineString`/`MultiLineString` de agua recibe una coordenada de flujo acumulada a lo largo de su recorrido (distancia desde el inicio de la línea, respetando la subdivisión existente para drapeado).
- El shader de `lineasMesh` (o una malla de agua equivalente) usa un uniform de tiempo y la coordenada de flujo para dibujar trazos/brillo que avanzan a lo largo de la línea en su dirección de origen, simulando corriente.
- Se conservan color base `#2f76a0`, opacidad, grosor, orden de dibujo, drapeado sobre el terreno, tema claro/oscuro y el resto de líneas no acuáticas sin animación.

### 3. Animación de polígonos de agua

- Los polígonos de agua reciben un efecto de ondas suaves desplazándose lentamente sobre el relleno, usando el mismo uniform de tiempo y coordenadas locales de la malla.
- Se conservan el relleno `#63a4c9`, borde `#2f76a0`, opacidad base, `depthWrite`, drapeado y colores actuales; no se tapan edificios/etiquetas ni se cambia la jerarquía de profundidad.
- El efecto es sutil y no parpadeante, legible tanto en tema claro como oscuro.

### 4. Ciclo de vida y rendimiento

- La animación corre en **2D y 3D** en el **mapa principal** (`Mapa3D`) cuando hay al menos una capa de agua visible con geometría animable. Está siempre activa con la capa de agua visible; si el corte no tiene geometrías animables, el bucle no corre.
- Las instancias de `CapaManzanas3D` de `VistaDividida` (comparación/referencia) se crean sin animación: no ejecutan bucle ni repintados de agua y conservan el aspecto estático actual.
- Se usa un bucle ligero con `requestAnimationFrame` y un límite de FPS bajo (orientativo 15–20 fps) que solo actualiza el uniform de tiempo y solicita repintado mientras hay agua visible; no se reconstruyen geometrías por frame.
- El bucle se detiene cuando: no hay capas de agua visibles, el mapa se destruye/desmonta, la pestaña queda oculta (`document.hidden`) o el usuario tiene `prefers-reduced-motion: reduce`. En `prefers-reduced-motion`, el agua se dibuja estática como ahora.
- Debe evitarse duplicar bucles/bucles huérfanos al cambiar de corte/ciudad o destruir el mapa (`onRemove`, limpieza de timers/rAF).
- Exponer un indicador para pruebas en `#mapa.dataset.aguaAnimada` (`"1"`/`"0"`) o equivalente, sin afectar la UI.

## Supuestos

1. La animación es un efecto visual procedural en shader; no se descargan texturas, sprites, vídeos ni datos nuevos.
2. En los datos actuales solo las capas `100` y `222` tienen geometrías de agua; las capas de puntos (Río, Presa, Estanque, etc.) son etiquetas y no se animan.
3. El agua se anima automáticamente cuando su capa está encendida; no se añade un control de usuario nuevo en esta versión.
4. La animación es deliberadamente sutil y de bajo coste; no es una simulación hidrodinámica real ni reflejos realistas.
5. Los tests de navegador pueden verificar la animación mediante el indicador de dataset y la ausencia de errores JS, sin comparar píxeles de forma frágil.

## Project Structure

```text
web/lib/capasVectoriales.ts   # marca vértices de agua y añade coordenada de flujo (líneas) / datos para polígonos
web/lib/capa3d.ts             # shader/uniform de tiempo, materiales de agua, opción de animación y bucle rAF con limpieza
web/components/Mapa3D.tsx     # activa la animación en el mapa principal y expone el dataset de pruebas
web/components/VistaDividida.tsx # usa CapaManzanas3D sin animación; sus mapas quedan estáticos
web/lib/capas.ts              # sin cambios de paleta; color "5" existente
web/lib/capasVectoriales.test.ts # pruebas de atributos/geometría de agua
tests/test_browser.py         # activar capa 100/222, comprobar dataset y ausencia de errores
SPEC-agua-animada.md          # este documento
```

## Testing Strategy

- **Vitest:**
  - `construirCapasVectoriales`: features de capa color `"5"` reciben datos de flujo/agua; features de otras capas no; líneas conservan colores, drapeado y subdivisión; polígonos conservan vértices/colores esperados.
  - Prueba pura de avance de flujo/tiempo si se extrae a helper (el patrón cambia con el tiempo y se mantiene acotado).
- **Navegador (`tests/test_browser.py`):**
  - En AGUASCA 1993 activar la capa `100` (y `222` si está presente); esperar `#mapa.dataset.aguaAnimada === "1"` y que la animación esté activa sin errores JS.
  - Apagar la capa de agua: `data-agua-animada` pasa a `"0"` y no hay más repintados de animación.
  - Activar la vista dividida: el mapa principal mantiene su animación y los mapas de la vista dividida no crean bucles ni repintados de agua.
  - Cambiar de corte/ciudad o destruir el mapa no deja errores ni temporizadores huérfanos.
  - Resto de pruebas de capas, etiquetas, 3D, búsqueda y PWA siguen pasando.
- **Manual:** revisar ríos/arroyos y polígonos de agua en 2D y 3D, tema claro/oscuro, rendimiento en SALTILLO 1993 y que no distraiga de edificios/etiquetas.

## Commands

```powershell
cd web
npm run typecheck
npm run lint
npm test
npm run build
cd ..
python -m unittest discover -s tests -v
```

## Boundaries

- **Always:** mantener la animación sutil y de bajo coste; conservar colores, drapeado, colisiones, etiquetas, temas y funciones actuales; respetar `prefers-reduced-motion`; limpiar rAF y materiales al desmontar; ejecutar pruebas y build.
- **Ask first:** añadir un control de UI para activar/desactivar o regular velocidad/intensidad; animar capas que no sean color `"5"`; animar los mapas de la vista dividida; animar las capas de puntos de agua; cambiar los colores de agua.
- **Never:** modificar JSON/datos/generador; añadir dependencias o recursos externos; convertir el agua en algo que tape edificios/etiquetas o rompa el render 2D/3D; dejar bucles rAF corriendo al ocultar la capa o destruir el mapa.

## Success Criteria

1. Con capas de agua visibles (`100`/`222`), el mapa principal muestra en 2D y 3D trazos/brillo avanzando por las líneas y ondas suaves en los polígonos, sin control adicional.
2. Las capas de agua apagadas, otras capas, puntos de agua, etiquetas, edificios y los mapas de la vista dividida no se animan ni cambian de aspecto; `prefers-reduced-motion` deja el agua estática.
3. El bucle de animación se limita a ~15–20 fps, se pausa con la pestaña oculta y se limpia al desmontar sin errores JS; no se crean bucles en la vista dividida.
4. Pasan typecheck, lint, Vitest, build y pruebas Python/navegador; no hay dependencias nuevas.
