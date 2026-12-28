# Spec Delta: etiquetas visibles al mover el mapa

Status: implemented

## Objetivo

Corregir que las etiquetas desaparezcan cuando el usuario mueve, rota, inclina o hace zoom en el mapa. En el caso reportado (etiquetas de rasgos/equipamiento como `CAPILLA` y `PLAZA MAYOR` en los primeros cortes de Aguascalientes), las insignias se ven en la vista desde arriba y desaparecen al mover/inclinar el mapa, aunque siguen dentro del encuadre.

Decisiones aprobadas para esta corrección:

1. La exención total de oclusión 3D aplica **solo a insignias** (rasgos `tabla: "R"` y equipamiento de capas con `color === "3"`).
2. Una insignia se mantiene visible basta con que su proyección siga dentro del contenedor del mapa; no se exige que el ancla alcance terreno visible.
3. La regla V13 de oclusión por caja completa **se retira también para etiquetas de texto**; las etiquetas de texto conservan únicamente la oclusión por punto de anclaje de V12.

## Current Behavior

- Las etiquetas se construyen en `web/lib/etiquetas.ts` (`construirEtiquetas`) y se colocan como `<span>` en `web/components/Mapa3D.tsx`.
- `Mapa3D.actualizarEtiquetas` recalcula posición, colisión y oclusión en cada render, y vuelve a colocar etiquetas en `moveend`, `rotate`, `resize` y después de reconstruir edificios (`colisionPendienteRef`).
- `CapaManzanas3D.estaOcluidaEtiqueta` (`web/lib/capa3d.ts:662-722`) devuelve `false` cuando `pitch <= 1` (2D cenital). Cuando `pitch > 1`:
  - prueba el ancla contra el terreno (`terrenoOcluye`);
  - muestrea la caja completa del texto/insignia y oculta la etiqueta si cualquier muestra toca un edificio (`edificioEnRayo`, a cualquier distancia), una cresta del terreno (`terrenoOcluye`) o no alcanza el terreno/horizonte (`rayoAlcanzaTerreno`).
- En `Mapa3D.actualizarEtiquetas`, el predicado de `colocarEtiquetas` llama a `estaOcluidaEtiqueta` también para las insignias (`dato.esInsignia === true`), que en el ejemplo son rasgos `tabla: "R"` (`CAPILLA`, `PLAZA MAYOR`). Si el predicado devuelve `true`, la etiqueta se marca `oculta = true`, `data-oculta="1"` y `display: none`.
- En la vista desde arriba (`pitch <= 1`) no se aplica esa oclusión y las dos insignias se ven. Al mover/inclinar el mapa en 3D, sus cajas quedan sobre manzanas/edificios simulados o terreno y se ocultan; al quedar ocultas no hay forma de recuperarlas salvo volver a una vista cenital o cambiar el ángulo hasta que ninguna muestra toque la escena.
- Las etiquetas de texto también pierden visibilidad en 3D en cuanto cualquier parte de su caja de texto se proyecta sobre un techo, ladera o el horizonte, aunque su punto de anclaje siga visible (regla V13, `SPEC-etiquetas-caja-completa.md`).

## New Behavior

### 1. Insignias visibles dentro del contenedor

- Las etiquetas con `esInsignia === true` (rasgos `tabla: "R"` y puntos de equipamiento de capas con `color === "3"`) **no se ocultan por oclusión de escena 3D** (edificios, terreno o horizonte) al mover, rotar, inclinar o hacer zoom en el mapa.
- Se mantienen visibles mientras su proyección siga dentro del contenedor del mapa; si salen del contenedor quedan recortadas por `overflow: hidden` y, si corresponde, ocultas por proyección de cámara (`cw <= 1e-9`). No se exige que el ancla alcance terreno visible.
- Conservan su ancla geográfica, elevación (`elevacionInsignia`), offset vertical/tallo/punto, orientación horizontal, prioridad (`BONO_PRIORIDAD_INSIGNIA`), colisión con otras etiquetas y ciclo de actualización en cada render/movimiento.
- Solo se descartan por colisión cuando otra etiqueta de mayor prioridad ocupa su caja; una etiqueta descartada no debe bloquear a otras en la colocación.
- Al dejar de estar ocultas por cámara/colisión recuperan `display` normal y `data-oculta="0"`.
- El clic/teclado sobre la insignia (`role="button"`, Enter/Espacio, `flyTo`) sigue funcionando después de mover el mapa.

### 2. Etiquetas de texto: se retira V13, se conserva la oclusión por ancla V12

- Las etiquetas de texto que no son insignia (vialidad, hidrografía, ferrocarril, barrios, otros textos) **dejan de usar la regla V13 de caja completa**: ya no se ocultan solo porque una parte de su caja de texto quede sobre un edificio, una ladera o el horizonte/sin terreno.
- Conservan la oclusión por **punto de anclaje** de V12 (`SPEC-etiquetas-sobre-terreno.md`): en 3D (`pitch > 1`), una etiqueta de texto se oculta si el rayo cámara→ancla es interceptado por un edificio **delante** del ancla o por una elevación del terreno delante del ancla. Si no hay edificios ni terreno visible, no se oculta por escena.
- En 2D (`pitch <= 1`) no hay oclusión, igual que antes.
- La colisión, la jerarquía visual (`claseJerarquiaEtiqueta`), el tamaño legible (`tamanoEtiquetaLegible`) y la supresión de duplicados cercanos se mantienen sin cambios.

### 3. Implementación mínima esperada

- En `web/lib/capa3d.ts` / `web/components/Mapa3D.tsx`:
  - para insignias (`esInsignia` / `dato.esInsignia`), omitir la consulta de oclusión de escena y mantener solo cámara/colisión/recorte del contenedor;
  - para etiquetas de texto, retirar el muestreo de caja completa, `edificioEnRayo` a cualquier distancia y la prueba de horizonte (`rayoAlcanzaTerreno`); restaurar la comprobación V12 contra el ancla (edificio delante y `terrenoOcluye` sobre el segmento cámara→ancla).
- No tocar JSON, generador, datos, estilos de insignia, ficha, búsqueda ni PWA.

## Supuestos

1. El fallo reportado corresponde a las insignias de rasgos/equipamiento mostradas en las capturas (`CAPILLA`, `PLAZA MAYOR`), visibles en vista cenital y ocultas al inclinar/mover el mapa en 3D.
2. “Mover el mapa” incluye arrastrar, rotar, inclinar y hacer zoom; la insignia permanece visible en todos esos casos mientras siga dentro del contenedor.
3. Las etiquetas siguen siendo DOM (`span.etiqueta-mapa` / `span.etiqueta-insignia`) y no se convierten a texturas WebGL.
4. Retirar V13 implica que las etiquetas de texto puedan quedar dibujadas sobre techos/laderas si su ancla está visible, como en V12; es una decisión aprobada.

## Project Structure

```text
web/components/Mapa3D.tsx      # distingue insignias vs texto en la colocación/oclusión
web/lib/capa3d.ts              # estaOcluidaEtiqueta: sin oclusión para insignias; V12 para texto
web/lib/etiquetas.ts           # sin cambios de contrato; esInsignia ya distingue rasgos/equipamiento
web/lib/oclusion.ts            # conserva utilidades V12 de ancla/edificio/terreno
tests/test_browser.py          # regresión de insignias al mover/inclinar y V12 de texto
SPEC-etiquetas-visibles-al-mover-mapa.md # este documento
```

## Testing Strategy

- **Vitest (si se extrae lógica pura):** una candidata con `esInsignia` no se descarta por oclusión; una etiqueta de texto sí se oculta cuando el edificio/terreno está delante de su ancla, pero no por una caja sobre un techo si el ancla está libre.
- **Navegador (`tests/test_browser.py`):**
  - Abrir Aguascalientes en un corte temprano (p. ej. 1575), activar capas `3A0` y `35K` (`CAPILLA`, `PLAZA MAYOR`), acercar/posicionar para que ambas se vean.
  - Comprobar que en 2D ambas son visibles.
  - Mover el mapa (arrastrar/rotar) e inclinarlo a 3D; comprobar que las insignias siguen con `display` visible, `data-oculta="0"`, dentro del contenedor y con clic/teclado funcional, sin errores JS.
  - Comprobar que una etiqueta de texto cuyo ancla queda detrás de un edificio/terreno se oculta en 3D, pero que una etiqueta de texto sobre un techo con ancla libre ya no se oculta por caja completa.
  - La prueba existente de oclusión en 3D (`test_etiquetas_se_ocultan_tras_edificios_en_3d`) sigue validando el ocultamiento por ancla (V12); se añadió `test_insignias_visibles_al_mover_mapa` para las insignias al mover/inclinar y conservar pruebas de colisión, prioridad, horizontalidad, tallo/punto.
- **Manual:** reproducir las dos capturas y confirmar que las insignias no desaparecen al mover el mapa; revisar colisiones y legibilidad.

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

- **Always:** mantener visibles las insignias dentro del contenedor al mover/rotar/inclinar/hacer zoom; conservar anclaje, colisión, prioridad, orientación horizontal, accesibilidad y clic; retirar V13 para texto y conservar V12 por ancla; probar en navegador.
- **Ask first:** eximir también de oclusión a etiquetas de texto; desactivar también la oclusión por ancla V12; cambiar el estilo o la elevación de las insignias.
- **Never:** modificar JSON/datos/generador; introducir dependencias; convertir etiquetas a WebGL; romper la colisión, la búsqueda, la ficha, la vista dividida o el PWA.

## Success Criteria

1. En el caso reportado (Aguascalientes temprano con `3A0`/`35K`, vista 2D → mover/inclinar a 3D), `CAPILLA` y `PLAZA MAYOR` siguen visibles, ancladas y clicables después de mover el mapa mientras estén dentro del contenedor.
2. Las insignias mantienen `data-oculta="0"` y `display` visible al mover/rotar/inclinar/hacer zoom dentro del contenedor.
3. Las etiquetas de texto ya no se ocultan por caja completa (V13 retirada); se ocultan solo si su ancla queda oculta por edificio/terreno delante en 3D (V12), sin cambios en 2D.
4. No cambian datos, estilos base, colisiones ni comportamiento 2D; pasan typecheck, lint, Vitest, build y pruebas Python/navegador.

## Decisiones aprobadas

1. La exención de oclusión 3D es solo para insignias.
2. Para insignias basta con que su proyección siga dentro del contenedor del mapa; no se exige terreno visible.
3. Se retira la regla V13 de caja completa también para etiquetas de texto; se conserva la oclusión por ancla de V12.
