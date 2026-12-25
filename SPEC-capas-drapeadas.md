# Spec Delta: Capas vectoriales y etiquetas drapeadas sobre el relieve — V4

Status: implemented

## Objective

Agregar al sitio las demás capas históricas del corte actual (además de Manzana): hidrografía, calles, ferrocarril, equipamientos, barrios, etc., con panel de capas, etiquetas rotadas con colisión y trazos que siguen el contorno de altura del terreno cuando **Relieve** (hillshade) está activo.

- **Entrega:** actualización de `web/` (Next.js + MapLibre + Three.js) publicada en GitHub Pages; datos sin cambios (`cortes/NN.json` ya incluye todas las capas).
- **Base:** modifica `SPEC-manzanas-3d.md` y `SPEC-exageracion-hillshade.md`.

## New Behavior

### 1. Panel de capas
- Sección **Capas** en el panel con todas las capas de `corteMeta.capas`: casilla, muestra de color, nombre y conteo de rasgos (`stats[layer].n`).
- Visibilidad inicial = capas con `activo: true` (solo Manzana `012`); la selección se conserva al cambiar de corte. `Calle` (`200`) queda apagada por defecto.
- Colores por `capas.color` con la paleta de la V1 (`PALETA_CAPAS` en `web/lib/capas.ts`); Manzana usa el gris sólido `#737373`.

### 2. Geometrías y etiquetas
- **Polígonos** de capas distintas de `012`: relleno translúcido (55%) + borde; **líneas** (incluidas las líneas de `012`): trazos de color por capa; **puntos**: etiquetas HTML (`etiqueta` o nombre de capa) con color por capa.
- Etiquetas: rotación normalizada desde `angulo`, tamaño según `altura` y zoom (tope 18 px, se encogen al alejar), prioridad por altura/color, colisión greedy con rectángulos rotados (SAT + rejilla) y reconstrucción al cambiar zoom/mover/cambiar capas.
- La capa Manzana se puede apagar/encender (oculta los prismas 3D y sus líneas).

### 3. Drapeado sobre el relieve
- Cuando **Relieve** está activo (`terreno` + variante de hillshade + `factorRelieve > 0` y Mapa base apagado), cada vértice de polígonos/líneas y cada etiqueta toma la elevación del DEM sobre los mismos triángulos de la malla (`elevacionBase` interpolada × factor de relieve), por lo que los trazos y etiquetas siguen el contorno de altura del terreno 3D.
- Con **Mapa base** activo o relieve en `0×`, las capas y etiquetas quedan planas a nivel del suelo (`z = 0`).
- Desplazamiento mínimo vertical (`2 m` rellenos, `3 m` líneas, `1.5 m` etiquetas) para evitar z-fighting con el terreno.

## Tech Stack

Sin dependencias nuevas: Three.js (`MeshBasicMaterial`/`LineBasicMaterial` con colores por vértice), DOM overlay para etiquetas y `ShapeUtils` para triangulación.

## Project Structure (cambios)

```text
web/lib/capas.ts              paleta por código de color y color de muestra
web/lib/capasVectoriales.ts   construcción de rellenos/líneas drapeados por elevación
web/lib/etiquetas.ts          etiquetas, rotación, tamaño, prioridad y colisión
web/lib/capa3d.ts             mallas de rellenos/líneas y callback de proyección por cuadro
web/components/Mapa3D.tsx     capas visibles, efecto vectorial, overlay y proyección de etiquetas
web/components/PanelCortes.tsx sección Capas
web/app/page.tsx              estado capasVisibles y alternar capa
web/app/globals.css           estilos de lista de capas y etiquetas
web/lib/*.test.ts             pruebas Vitest de paleta, vectorial y etiquetas
tests/test_data.py, tests/test_browser.py
```

## Testing Strategy

- **Vitest:** paleta y color de manzana; construcción vectorial (drapeado, desplazamientos, colores, 012 fuera de rellenos, líneas 012); etiquetas (rotación, tamaño, prioridad, colisión y elevación).
- **Navegador:** panel con 55 capas en 1993, activar Cuerpos de agua dibuja rellenos/líneas, activar Barrio muestra sus etiquetas y al apagarlo las quita; resto del flujo (3D, relieve, base, playback) sigue pasando sin errores JS.

## Boundaries

- **Always:** datos desde `web/public/data`; liberar geometrías al cambiar capas/corte; no romper export estático; atribuciones.
- **Never:** introducir fuentes externas de glifos o backend; requerir WebGL adicional.

## Out of Scope (Deferred)

- Etiquetas dentro del buffer de profundidad 3D (se ocultan/muestran por DOM encima del mapa); tooltips por rasgo individual.
- Colisión dependiente de la inclinación 3D (se recalcula con zoom/moveend).
