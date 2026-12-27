# Spec Delta: oclusión de toda la caja de la etiqueta en 3D — V13

Status: implemented

## Objetivo

Corregir el caso que aún se ve en 3D: las etiquetas siguen apareciendo sobre techos, muros y el horizonte aunque su punto de anclaje no esté tapado. La oclusión debe evaluar **toda el área de texto** de la etiqueta, no solo su ancla, y ocultarla completa si cualquier parte queda sobre un edificio, una elevación del terreno o fuera del terreno visible.

## Current Behavior (V12)

- `CapaManzanas3D.estaOcluidaEtiqueta()` lanza **un solo rayo** desde la cámara al punto de anclaje terreno (`localX, localY, z`) y lo prueba contra:
  - cajas AABB de edificios (índice espacial por celdas);
  - altura del terreno muestreada sobre ese mismo rayo.
- En `Mapa3D.actualizarEtiquetas`, si ese único rayo está tapado, la etiqueta se oculta completa (`display: none`, `data-oculta="1"`). En 2D (`pitch <= 1°`) no se aplica.
- El texto DOM no está centrado en el ancla: se dibuja con `translate(x, y) rotate(ang) translateY(-100%)`, por lo que ocupa un rectángulo de varios píxeles arriba/alrededor del ancla. El ancla puede estar en un hueco despejado de la calle mientras las letras se extienden sobre el techo de un edificio vecino o sobre el cielo/horizonte en vistas muy inclinadas.
- La captura de referencia muestra exactamente eso: etiquetas de calles sobre tejados y cerca del horizonte, con su ancla probablemente visible entre edificios.

## New Behavior

### 1. Muestreo de toda la caja de texto

- Calcular el rectángulo rotado real de cada etiqueta con la misma geometría que usa la colisión (`cajaEtiqueta(x, y, ancho, alto, rotacionEfectiva)`), ya que el ancla es la esquina inferior izquierda y el texto se extiende hacia arriba.
- Muestrear puntos distribuidos dentro de ese rectángulo (esquinas, centro, puntos medios y, para textos largos, una rejilla interior de al menos 5×3; mínimo 9 muestras representativas) en coordenadas de pantalla.
- Para cada punto de muestra, lanzar el rayo de cámara correspondiente en coordenadas locales y considerar la etiqueta **tapada** si:
  - **Edificio:** el rayo interseca cualquier caja AABB de edificio (en cualquier distancia; si el texto cae sobre la silueta de un techo/muro, debe ocultarse, aunque el edificio esté detrás del ancla).
  - **Terreno/colina:** con terreno visible, el rayo no alcanza el terreno dentro del área del mapa (punto sobre cielo/fondo/horizonte) **o** una elevación del terreno queda por delante del plano de la etiqueta (cresta que tapa la calle). Ninguna parte de la caja puede quedar apuntando hacia arriba sobre el horizonte/sin terreno: si una muestra no alcanza el terreno, se oculta la etiqueta.
- Si **cualquier** muestra está tapada, ocultar la etiqueta completa (`display: none`, `data-oculta="1"`), sin recorte parcial de letras. Si todas las muestras están libres, mostrarla respetando la colisión habitual.
- En 2D (`pitch <= 1°`) la oclusión sigue desactivada. Si no hay edificios ni terreno visible, no se oculta por escena.
- Mantener el comportamiento V11 (ángulo/giro/volteo legible) y la colisión actual; las etiquetas ocultas por oclusión no deben bloquear a otras etiquetas en la colocación.

### 2. Rendimiento e implementación

- Extender `web/lib/oclusion.ts` con funciones puras para:
  - generar las muestras interiores de un rectángulo rotado (`muestrearCajaEtiqueta`);
  - consultar si un rayo de pantalla toca edificio o queda fuera/por detrás del terreno (`capaTapadaEnPantalla` o equivalente).
- En `CapaManzanas3D`/`Mapa3D`:
  - reutilizar el índice de edificios ya construido en `setDatos` y el callback `setTerrenoOclusion`;
  - evaluar primero una muestra rápida (ancla/centro) y solo continuar con el resto si hace falta;
  - limitar el coste a etiquetas que pasaron la colisión y a muestras acotadas; sin asignaciones por muestra en cada frame;
  - recalcular al mover, rotar, inclinar, cambiar zoom, corte/ciudad, capas o relieve (igual que V12).
- Objetivo orientativo: mantener la interacción fluida en el corte más pesado (Saltillo 1993); si el muestreo completo es demasiado costoso en equipos lentos, degradar el número de muestras manteniendo primero esquinas+centro.

### 3. Sin cambios de datos ni de otras funciones

- No se modifican JSON, generador, edificios, relieve, colisiones, búsqueda, ficha ni PWA.
- En 2D las etiquetas siguen viéndose igual que antes; en 3D desaparecen cuando su caja de texto queda sobre edificio, colina o fuera del terreno.

## Supuestos

1. "Se siguen viendo las etiquetas" se refiere a etiquetas DOM dibujadas sobre edificios/techo/horizonte en 3D, no a la geometría de las calles.
2. Basta ocultar la etiqueta completa cuando cualquier muestra de su caja está tapada; no se recorta texto ni se convierte a textura WebGL.
3. Las etiquetas cerca del horizonte cuyo texto queda sobre cielo/fondo sin terreno visible también deben ocultarse.

## Project Structure

```text
web/lib/oclusion.ts          # muestreo de caja rotada y consultas de oclusión por rayo
web/lib/oclusion.test.ts     # pruebas de muestreo y oclusión de caja completa
web/lib/capa3d.ts            # consulta de caja/rayos contra edificios y terreno
web/components/Mapa3D.tsx    # oculta etiquetas si la caja queda tapada
tests/test_browser.py        # caso 3D con texto sobre edificios/horizonte oculto
SPEC-etiquetas-caja-completa.md # esta especificación
```

## Testing Strategy

- **Vitest:**
  - `muestrearCajaEtiqueta`: las muestras caen dentro del rectángulo rotado (incluye esquinas/centro para rotación 0 y ángulos de 30°/90°), cubre el ancho/alto y devuelve cantidad acotada.
  - Oclusión de caja: un rayo central libre pero una esquina tapada por una caja AABB marca la etiqueta como oculta; una caja detrás de todas las muestras no oculta; una cresta de terreno que cruza una muestra oculta; punto sin terreno visible (cielo) oculta cuando el terreno está activo.
  - En 2D (`pitch <= 1`) no oculta; sin edificios/terreno no oculta.
- **Navegador:**
  - Aguascalientes 1993 en 3D (`pitch > 45°`) con capa `200` activa: etiquetas con texto sobre edificios o cerca del horizonte deben tener `data-oculta="1"`/`display: none`; las etiquetas visibles no deben quedar sobre cajas de edificios (comprobar al menos casos de ancla libre con caja tapada).
  - Vista 2D: todas las etiquetas de Calle vuelven a estar visibles como antes.
  - Rotar/panear/zoom recalcula la oclusión; sin errores JS; resto de pruebas V1–V12 pasan.
- **Manual:** vista 3D muy inclinada como en la captura; comprobar que no queden nombres de calles pintados sobre techos ni sobre el horizonte; revisar rendimiento al arrastrar.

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

- **Always:** evaluar la caja completa de la etiqueta en 3D y ocultarla completa si alguna muestra está sobre edificio, colina o fuera del terreno; conservar V11, colisión y 2D; no tocar datos; ejecutar pruebas y build antes de commit.
- **Ask first:** recortar parcialmente letras; convertir etiquetas a texturas WebGL/planas; ocultar etiquetas en 2D; cambiar el número de muestras de forma significativa.
- **Never:** modificar JSON/generador; romper rotación/legibilidad, búsqueda, ficha o PWA; introducir dependencias nuevas.

## Success Criteria

1. En 3D ninguna etiqueta visible queda dibujada sobre un techo/muro, una ladera o el horizonte sin terreno.
2. La oclusión usa toda la caja de texto y oculta la etiqueta completa; en 2D y zonas despejadas las etiquetas siguen visibles y legibles.
3. El rendimiento sigue siendo fluido en el corte más pesado y pasan Vitest, typecheck, lint, build y pruebas Python/navegador.

## Decisiones aprobadas

1. La etiqueta se oculta también cuando su texto cae sobre un edificio **detrás** de su ancla: cualquier techo bajo la caja de texto la oculta.
2. La caja de texto no debe apuntar hacia arriba sobre el horizonte o el cielo: si alguna muestra no alcanza el terreno visible (con relieve activo), la etiqueta completa se oculta.
