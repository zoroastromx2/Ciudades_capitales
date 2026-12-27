# Spec Delta: panel de capas desde un icono en el mapa — V9

Status: implemented

## Objetivo

Mover la lista de capas del corte fuera del panel lateral y mostrarla como un **panel flotante desplegable desde un icono sobre el mapa**, sin cambiar los datos, las capas disponibles ni el comportamiento de encendido/apagado.

## Current Behavior

- `web/components/PanelCortes.tsx` incluye la sección `<section className="capas-seccion">` con el título `Capas`, el contador `#capas-total` y la lista `#capas` de checkboxes (`id="capa-{layer}"`, `data-layer={capa.layer}`), siempre visible dentro del panel lateral.
- El panel lateral también contiene ciudad, línea de tiempo, resumen de manzanas, controles 3D/relieve/OSM y pie de fuentes.
- El estado `capasVisibles` vive en `web/app/page.tsx` y se pasa a `PanelCortes` (solo para dibujar la lista) y a `Mapa3D` (para renderizar). Cambiar de corte conserva la selección de capas; cambiar de ciudad la reinicia a las capas activas del primer corte.
- En el mapa ya hay controles flotantes: navegación/zoom arriba a la derecha, escala/atribución abajo a la derecha, ficha de edificio arriba a la izquierda, y avisos/estado abajo.
- Pruebas actuales: `tests/test_browser.py` cuenta `#capas input[type=checkbox]` y hace clic directo en `#capa-100`, `#capa-503`, etc.; `tests/test_data.py` verifica que `PanelCortes.tsx` contiene `#capas`, `capas-total` y `data-layer`.

## New Behavior

### 1. Icono de capas en el mapa

- Añadir un botón flotante con icono de capas (SVG inline, sin dependencias nuevas) dentro de `#mapa-wrap`, por encima del canvas y de las etiquetas.
- Posición propuesta: arriba a la derecha, debajo del control de navegación/zoom de MapLibre (`right: 10px`), con tamaño táctil mínimo de 44×44 px y estilo acorde al panel (fondo papel, borde línea, acento al hover/focus).
- Accesibilidad: `id="btn-capas"`, `type="button"`, `aria-label`/`title` que alterne entre `Mostrar capas` y `Ocultar capas`, `aria-expanded`, `aria-controls="panel-capas"`. El SVG lleva `aria-hidden="true"`.
- No debe taparse con la ficha flotante de edificio ni con los controles de navegación; en móvil debe quedar dentro del área visible del mapa.

### 2. Panel flotante de capas

- Crear `web/components/PanelCapas.tsx` (o componente equivalente en `components/`) que reciba `capasCorte`, `capasVisibles` y `onAlternarCapa`, y se renderice en `web/app/page.tsx` dentro de `#mapa-wrap`.
- Cerrado por defecto. Al pulsar `#btn-capas` se despliega un panel flotante anclado junto al icono (debajo o a su izquierda según espacio) con:
  - Cabecera `Capas`, contador `#capas-total` con `{capasCorte.length} capas` y botón de cierre accesible (`id="btn-cerrar-capas"`, `aria-label="Cerrar capas"`).
  - La misma lista `#capas` con checkboxes `id="capa-{layer}"`, `data-layer={capa.layer}`, muestra de color, nombre y conteo por capa, en el mismo orden de `corteMeta.capas`.
  - Scroll interno si no caben todas las capas (`max-height` ligado al alto del mapa).
- Mantener el panel abierto mientras se activan/desactivan varias capas; cada cambio actualiza el mapa (edificios, vectores, etiquetas) en el acto y conserva el estado al cerrar/reabrir o cambiar de corte.
- Cerrar con: segundo clic en el icono, botón cerrar, tecla `Escape` o clic/tap fuera del panel y del icono. Al cerrar con Escape, devolver el foco a `#btn-capas`.
- El panel no debe quedar recortado por el borde del mapa ni tapar los controles de navegación; en pantallas estrechas ocupa un ancho máximo `min(300px, calc(100vw - 24px))` con scroll vertical.
- Eliminar la sección de capas del panel lateral (`PanelCortes.tsx`); el panel lateral conserva ciudad, timeline, resumen, vista 3D, exageración, contexto/relieve y pie de fuentes. No duplicar la lista en ambos sitios.

### 3. Estado y datos

- `capasVisibles` sigue siendo estado de `page.tsx`; no cambia el esquema de datos, los JSON, `buscar.json`, `meta.json` ni el generador.
- `Mapa3D` no cambia su contrato de capas visibles; solo recibe el estado desde `page.tsx` como ahora.
- La búsqueda (`BuscadorHistorico`) sigue activando capas ocultas mediante el mismo callback; si el panel de capas está cerrado, la capa se activa igualmente y al abrirlo se refleja el checkbox marcado.
- La ficha flotante, el botón de fuentes y los avisos de estado no cambian de comportamiento.

## Supuestos

1. "Capas" son las capas históricas del corte (checkboxes de `corteMeta.capas`), no los controles de contexto `Relieve`/`Mapa base`; estos permanecen en el panel lateral.
2. El icono va sobre el mapa, no en la cabecera del panel lateral.
3. Se mantiene la misma información y orden de cada capa; no se añaden agrupaciones, buscador de capas ni nuevos datos.

## Project Structure

```text
web/components/PanelCapas.tsx   # icono + panel flotante de capas
web/components/PanelCortes.tsx  # retira la sección de capas del panel lateral
web/app/page.tsx                # renderiza PanelCapas en #mapa-wrap y conserva capasVisibles
web/app/globals.css             # estilos del icono y panel flotante (responsive, foco visible)
web/lib/capas.ts                # sin cambios (colorMuestraCapa)
tests/test_data.py              # actualiza aserciones de ubicación de #capas/capas-total
tests/test_browser.py           # abre/cierra icono y opera capas desde el panel flotante
```

## Testing Strategy

- **Datos/estructura:** comprobar que `PanelCapas.tsx` contiene `#btn-capas`, `#panel-capas`, `#capas`, `#capa-{layer}` y `data-layer`; que `PanelCortes.tsx` ya no contiene la sección de capas; que los datos no cambiaron.
- **Navegador:**
  - Al cargar, `#btn-capas` es visible con `aria-expanded="false"` y el panel está oculto.
  - Clic en `#btn-capas` abre el panel con 55 checkboxes en Aguascalientes 1993 (y el conteo de capas), `aria-expanded="true"`.
  - Activar/desactivar `#capa-012`, `#capa-100` y `#capa-503` desde el panel produce los mismos cambios de mapa/etiquetas que antes (edificios, rellenos/líneas, etiquetas), y el estado persiste al cerrar/reabrir.
  - Escape y clic fuera cierran el panel; Escape devuelve foco a `#btn-capas`; el botón de cerrar funciona.
  - La búsqueda que activa una capa oculta actualiza el checkbox al abrir el panel.
  - En viewport móvil (390×844) el icono y el panel quedan dentro del mapa visible y no se solapan con los controles de navegación ni con la ficha de edificio.
  - Sin errores JS; resto de flujos (ciudad, timeline, 3D, relieve, OSM, ficha, fuentes, PWA) siguen pasando.
- **Vitest:** sin lógica pura nueva obligatoria; si se extrae algún helper de estado/posición, cubrirlo. Mantener las 44 pruebas existentes.
- **Manual:** revisar apertura/cierre con ratón y teclado, scroll con 55 capas y aspecto en móvil.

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

- **Always:** mantener los mismos ids de checkboxes (`capa-{layer}`) y el mismo estado de capas; accesibilidad por teclado y foco visible; que el icono/panel no tapen controles del mapa; conservar todas las funciones V1–V8 y el sitio estático sin nuevas dependencias.
- **Ask first:** mover también `Relieve`/`Mapa base` al panel flotante; cambiar el diseño de las filas de capa; agregar agrupación o buscador de capas.
- **Never:** duplicar la lista de capas en panel lateral y flotante; cambiar datos/JSON o la lógica de renderizado de capas; romper búsqueda, ficha, PWA o el fallback sin WebGL.

## Success Criteria

1. La lista de capas ya no está en el panel lateral y se despliega desde un icono flotante en el mapa.
2. Abrir/cerrar el panel (icono, botón cerrar, Escape, clic fuera) funciona con teclado y ratón; el estado de capas se conserva y el mapa reacciona igual que antes.
3. El icono y el panel son usables en escritorio y móvil sin tapar navegación, ficha ni otros controles.
4. Todas las pruebas, build y despliegue de GitHub Pages siguen pasando sin cambios en los datos.

## Decisiones aprobadas

1. El icono de capas va arriba a la derecha, debajo del control de zoom/brújula.
2. `Relieve` y `Mapa base` se quedan en el panel lateral.
3. Al abrir el panel de capas se cierra la ficha de edificio si estaba visible, para evitar solapes en móvil.
