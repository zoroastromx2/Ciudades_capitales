# Spec Delta: etiquetas apoyadas y ocultas por el terreno/edificios — V12

Status: implemented (ampliado por V13 `SPEC-etiquetas-caja-completa.md` para evaluar toda la caja de texto y el horizonte)

## Objetivo

Hacer que las etiquetas de calles y capas históricas se comporten como si estuvieran **sobre el terreno** en la vista 3D: ancladas a la cota del DEM y **ocultas cuando un edificio o una elevación del terreno queda delante de ellas**, en lugar de dibujarse siempre por encima de todo el canvas.

En la captura de referencia, los nombres de calles se pintan sobre techos y muros de edificios que están en primer plano porque el overlay DOM de etiquetas no participa en el buffer de profundidad.

## Current Behavior

- `web/lib/etiquetas.ts` calcula `z: elevacion(lon, lat) + 1.5`, así que la etiqueta ya está anclada a la altura del terreno (DEM) cuando el relieve está activo.
- `web/components/Mapa3D.tsx` proyecta cada etiqueta con la matriz de la cámara (`actualizarEtiquetas`) y la coloca como `<span>` en `#etiquetas-mapa`, un overlay DOM por encima de todo el canvas.
- La colisión solo evita solapes entre etiquetas; no hay prueba de profundidad contra edificios, terreno ni contra la capa 3D. Por eso una etiqueta anclada a una calle detrás de un edificio se ve sobre el techo o el muro, y al girar/inclinar el mapa el texto parece flotar.
- En vista 2D cenital (`pitch = 0`) las etiquetas deben seguir funcionando igual; en 3D con `pitch > 0` y con relieve activo es donde se nota el problema.
- Restricciones vigentes: V11 mantiene el ángulo de vialidad y su giro con el mapa (volteando para seguir legible); hidrografía/ferrocarril horizontales; las etiquetas deben seguir siendo texto DOM nítido y accesible, sin añadir dependencias.

## New Behavior

### 1. Oclusión de etiquetas contra la escena 3D

- Al calcular la posición de cada etiqueta en `Mapa3D`/`CapaManzanas3D`, comprobar si el rayo desde la cámara hasta el punto de anclaje de la etiqueta (en coordenadas locales del terreno) es interceptado antes por:
  - **Edificios simulados:** cajas AABB ya disponibles en `CapaManzanas3D.cajas` (incluye cimentación/techo), usando un índice espacial para no recorrer todas las cajas por etiqueta.
  - **Terreno:** muestreo de la malla `terreno`/`elevacion` a lo largo del segmento cámara→ancla para detectar colinas o crestas que queden delante.
- Si el ancla está oculta, ocultar la etiqueta completa (`display: none`, `data-oculta="1"`) y no mostrarla hasta que la cámara, el corte, las capas o el relieve vuelvan a dejarla visible. No se hace recorte parcial del texto.
- La comprobación se hace sobre etiquetas que ya pasaron la colisión de texto (para reducir coste) y se recalcula al renderizar/mover, rotar, inclinar, cambiar zoom, cambiar de corte/ciudad, activar/desactivar capas o cambiar relieve.
- En vista 2D (`pitch <= 1°`) la oclusión se desactiva para conservar la visibilidad actual de las etiquetas. En 3D, si no hay edificios ni terreno visible, tampoco se oculta nada por escena. Las etiquetas siguen ancladas a `z = elevacion + 1.5` y conservan el comportamiento V11 de rotación/legibilidad.
- No se deforma el texto en perspectiva ni se convierte a textura: sigue siendo DOM nítido; "sobre el terreno" significa ancla en el DEM y oclusión por la escena 3D, no texto plano proyectado en WebGL.

### 2. Algoritmo y rendimiento

- Añadir a `CapaManzanas3D` / `Mapa3D` una consulta de oclusión reutilizable (pura y testeable donde sea posible):
  - obtener origen de cámara y rayo en coordenadas locales a partir de la matriz de proyección;
  - prueba rayo-AABB con distancia mínima; índice espacial (rejilla uniforme por celdas, p. ej. 100 m) construido al llamar `setDatos`;
  - prueba de altura del terreno por muestreo del segmento (con `muestrearElevacion` o la malla local) cuando `terreno`/`relieve` estén activos.
- La consulta debe ser rápida para el corte más pesado (Saltillo 1993): solo etiquetas visibles tras colisión, sin asignar objetos por etiqueta en cada frame; objetivo orientativo < 5 ms adicionales por frame en escritorio.
- Alternativa descartada por ahora: sustituir las etiquetas DOM por texto texturizado en Three.js; perdería nitidez, accesibilidad y la lógica V11 de rotación/colisión, con más complejidad de atlas y fuentes.

### 3. Interacción con el resto del mapa

- La ficha flotante, búsqueda, capas, relieve, edificios, PWA y controles siguen igual.
- Al ocultar una etiqueta por oclusión no se modifica su estado de colisión ni el de otras etiquetas; al quedar libre vuelve a mostrarse (respetando la colisión).
- Los `data-layer`, `data-rotacion-base` y el resto de atributos de prueba se conservan; las etiquetas ocultas pueden seguir en el DOM con `display: none`/`visibility: hidden` o marcarse con `data-oculta="1"` para pruebas.

## Supuestos

1. "Sobre el terreno" significa que la etiqueta no debe atravesar techos/muros ni colinas: se mantiene como texto DOM legible, anclado al DEM, y se oculta cuando la escena 3D está delante.
2. La oclusión se evalúa por el ancla (y opcionalmente el centro del texto); no se hace recorte parcial letra por letra contra edificios.
3. En 2D cenital se conserva la visibilidad actual de etiquetas.

## Project Structure

```text
web/lib/oclusion.ts            # rayo-AABB, índice espacial por celdas y muestreo de terreno (puro)
web/lib/oclusion.test.ts       # pruebas Vitest de oclusión
web/lib/capa3d.ts              # índice de cajas, oclusión de edificios/terreno y rayo local
web/components/Mapa3D.tsx      # oculta etiquetas ocluidas (data-oculta), recalcula al navegar
tests/test_browser.py          # etiquetas ocultas en 3D y visibles en 2D
SPEC-etiquetas-sobre-terreno.md # esta especificación
```

## Testing Strategy

- **Vitest:**
  - Rayo-AABB: detecta caja delante del ancla, no la detecta si está detrás o fuera del rayo; respeta cimentación/techo de `cajas`.
  - Índice espacial: devuelve las mismas cajas candidatas que el recorrido completo para varios haces.
  - Terreno: un punto de ancla detrás de una cresta se marca oculto; un punto en un valle visible no; con relieve 0 no hay oclusión por altura.
  - No altera el estado de colisión ni la rotación V11.
- **Navegador:**
  - En Aguascalientes 1993 en 3D inclinado (pitch > 0), con capa `200` activa, comprobar que al menos una etiqueta de calle queda oculta tras un edificio en primer plano (`data-oculta`/display) y que una etiqueta en primer plano sigue visible.
  - Al rotar/desplazar el mapa, las etiquetas ocultas/visibles se recalculan; en 2D (`2D` cenital) las calles siguen visibles como antes.
  - Con relieve activo, una etiqueta detrás de una elevación no se dibuja sobre la ladera.
  - Sin errores JS; resto de pruebas V1–V11 siguen pasando.
- **Manual:** vista 3D con Calle/Hidrografía, giro y paneo; comprobar que los nombres no atraviesan techos ni cerros y que la lectura sigue siendo nítida.

## Commands

```powershell
cd web
npm run typecheck
npm run lint
npm test
npm run build
cd ..
$env:SIHCA_SOURCE = "E:\Disco D\IRIS 4.0\2026\SIHCA\EXPORT_GEO"
python -m unittest discover -s tests -v
```

## Boundaries

- **Always:** anclar al DEM y ocultar etiquetas cuando edificio/terreno quede delante en 3D; preservar V11 (ángulos/giro/legibilidad), colisión, accesibilidad y rendimiento; no tocar datos/JSON; ejecutar pruebas y build antes de commit.
- **Ask first:** recortar parcialmente el texto contra el edificio; convertir etiquetas a texturas WebGL/planas; ocultar etiquetas en 2D; cambiar el umbral de muestreo del terreno o el tamaño de celda del índice.
- **Never:** modificar el generador o los datos históricos; introducir dependencias; perder nitidez del texto o romper la búsqueda/ficha/PWA.

## Success Criteria

1. En 3D, las etiquetas ancladas al terreno se ocultan cuando un edificio o una colina queda delante; no se pintan sobre techos/muros ni laderas.
2. En 2D y en zonas despejadas las etiquetas siguen visibles, nítidas y con el comportamiento V11 de orientación/rotación.
3. La oclusión se recalcula al navegar/girar/zoom/cambiar capas y mantiene un rendimiento aceptable en el corte más pesado.
4. Pasan Vitest, typecheck, lint, build y pruebas Python/navegador; el sitio publicado conserva todas las funciones previas.

## Decisiones aprobadas

1. Se oculta la etiqueta completa cuando el ancla queda tapada; no hay recorte parcial del texto.
2. La oclusión aplica tanto por edificios como por colinas/elevaciones del terreno.
