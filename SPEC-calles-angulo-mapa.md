# Spec Delta: etiquetas de vialidad con su ángulo y giro del mapa — V11

Status: implemented

## Objetivo

Corregir el comportamiento de las etiquetas de **vialidad** (`Calle`, `Carretera`, `Camino`, `Boulevard`, `Avenida`, `Terracería`, `Calzada`, `Paseo`, `Circuito`, `Andador`, `Callejón`, `Cerrada`, `Prolongación`, etc.) para que:

- conserven el ángulo indicado por el campo `angulo` del dato (normalizado como antes para que el texto no quede de cabeza en orientación norte);
- giren junto con el mapa cuando cambia el `bearing` (al arrastrar con botón derecho, usar la brújula o el botón 3D).

Esto reemplaza para vialidad la decisión de V10 (`SPEC-calles-horizontales.md`), que las dejó horizontales. El resto del comportamiento V1–V10 se mantiene.

## Current Behavior

- V10 añadió `esCapaHorizontal()` en `web/lib/etiquetas.ts`: devuelve `true` para vialidad, hidrografía y `210 Vía de ferrocarril`. En esos casos `construirEtiquetas()` fuerza `rotacion = 0`.
- Las etiquetas no horizontales usan `rotacion = normalizarRotacion(props.angulo)` (p. ej. `100 → 80`).
- `web/components/Mapa3D.tsx` pinta cada etiqueta con `translate(x,y) rotate(rotacion) translateY(-100%)` y su caja de colisión con esa misma rotación fija; nunca lee `map.getBearing()`. Al girar el mapa, las etiquetas solo cambian de ancla, no de orientación.
- Pruebas actuales: `etiquetas.test.ts` espera `rotacion === 0` para capas `200`, `101` y `210`; `test_browser.py::test_calles_e_hidrografia_horizontales` verifica que las etiquetas de `200`, `101` y `210` no tengan `rotate(...)` antes ni después de girar el mapa.

## New Behavior

### 1. Clasificación de etiquetas

- En `web/lib/etiquetas.ts`:
  - La vialidad deja de considerarse horizontal mediante `esCapaVialidad()`: `200, 201, 202, 203, 204, 205, 206, 208, 209, 20A, 20B, 20D, 20G, 20H, 20I, 20J`.
  - `esCapaHorizontal()` sigue siendo `true` para hidrografía (`100, 101, 102, 105, 112, 113, 115, 220, 221, 222, 224, 225, 22A, 230`) y `210 Vía de ferrocarril` (comportamiento V10).
- `EtiquetaDato` añade `giraConMapa: boolean`: `true` solo para vialidad; `false` para hidrografía, ferrocarril y demás capas.

### 2. Ángulo base y giro con el mapa

- `construirEtiquetas` calcula:
  - vialidad: `rotacion = normalizarRotacion(props.angulo)` y `giraConMapa = true`.
  - capas horizontales (hidrografía, `210`): `rotacion = 0`, `giraConMapa = false`.
  - demás capas: `rotacion = normalizarRotacion(props.angulo)`, `giraConMapa = false` (sin cambios).
- En `Mapa3D`, para cada etiqueta:
  - `rotacionEfectiva = normalizarOrientacion(dato.rotacion - bearing)` si `dato.giraConMapa`, donde `bearing = map.getBearing()`; en caso contrario `rotacionEfectiva = dato.rotacion`.
  - `normalizarOrientacion()` mantiene el ángulo en el rango legible `(-90°, 90°]`, volteando 180° la etiqueta cuando quedaría de cabeza.
  - `InfoCuadroEtiquetas` incluye `bearing` leído de `map.getBearing()` en cada render de la capa 3D, por lo que la orientación cambia en vivo mientras se gira el mapa y no solo al terminar.
  - El transform CSS usa `rotate(rotacionEfectiva)` (se omite solo si es 0).
- Las cajas de colisión usan `rotacionEfectiva`; al cambiar `bearing` se recalcula la colisión (`map.on("rotate", marcarColision)` además de `moveend`/`resize`).

### 3. Alcance y datos

- Solo cambia la orientación de las etiquetas de vialidad; sus anclas, texto, tamaño, color, prioridad y colisión siguen igual.
- Hidrografía y `210` permanecen horizontales según V10; barrios/equipamientos/etc. conservan su comportamiento actual (ángulo fijo sin `bearing`).
- No se modifican JSON, `meta.json`, `buscar.json`, generador, edificios, relieve ni capas.

## Supuestos

1. "Calles, camino, terracería, boulevard, etc." son las capas de vialidad listadas arriba.
2. El campo `angulo` sigue en décimas de grado y se normaliza con `normalizarRotacion` como en V4.
3. Las etiquetas viales se voltean 180° cuando quedarían invertidas, para permanecer siempre legibles.

## Project Structure

```text
web/lib/etiquetas.ts          # esCapaVialidad, esCapaHorizontal, normalizarOrientacion, giraConMapa
web/lib/etiquetas.test.ts     # vialidad con ángulo, hidrografía/210 horizontales
web/lib/capa3d.ts             # InfoCuadroEtiquetas incluye bearing
web/components/Mapa3D.tsx     # rotacionEfectiva con bearing, colisión y data attrs
tests/test_browser.py         # Calle rota con bearing y se voltea; hidrografía/210 horizontales
SPEC-calles-angulo-mapa.md    # esta especificación
```

## Testing Strategy

- **Vitest:**
  - `esCapaVialidad` verdadero para `200`, `201`, `204`, `20A`, `20I`, etc.; `esCapaHorizontal` falso para vialidad y verdadero para hidrografía (`101`, `112`, `221`, `230`) y `210`.
  - `normalizarOrientacion` mantiene el ángulo en `(-90°, 90°]` y voltea 180° cuando corresponde (`100 → -80`, `-100 → 80`, `180 → 0`, etc.).
  - `construirEtiquetas` con vialidad `angulo: 100` devuelve `rotacion === 80` y `giraConMapa === true`; con `101`/`210` devuelve `rotacion === 0` y `giraConMapa === false`; con `503` `angulo: 100` devuelve `80` y `false`.
  - `cajaEtiqueta` sigue recibiendo la rotación efectiva; pruebas de colisión existentes pasan.
- **Navegador:**
  - En Aguascalientes 1993, activar capas `200` (Calle), `101` (Río) y `210` (Ferrocarril). Las etiquetas de `200` tienen `rotate(...)` derivado de `angulo`; las de `101`/`210` no tienen rotación.
  - Tras girar el mapa con arrastre derecho, el `bearing` cambia y los ángulos efectivos de las calles cambian según `normalizarOrientacion(base - bearing)` (datos `data-rotacion-base` y `#mapa.dataset.bearing`), permaneciendo todos en `[-90°, 90°]`; hidrografía/ferrocarril siguen sin rotación.
  - Resto de flujos (capas, búsqueda, ficha, fuentes, PWA, 3D, relieve) pasan sin errores JS.
- **Manual:** activar Calle/Avenida, girar con botón derecho/brújula y 3D; comparar alineación con las calles; revisar colisiones; probar zoom y móvil.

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

- **Always:** vialidad usa `angulo` normalizado y gira con `bearing`, volteándose para seguir legible; hidrografía/`210` horizontales y resto sin cambios; no tocar datos; ejecutar pruebas y build antes de commit.
- **Ask first:** aplicar ángulo + giro también a hidrografía o `210`; hacer girar con el mapa barrios/equipamientos; permitir texto invertido.
- **Never:** modificar JSON/alturas/edificios/relieve; romper colisión o prioridad; introducir dependencias.

## Success Criteria

1. Las etiquetas de vialidad conservan el ángulo derivado de `angulo` y giran con el mapa, tanto en vivo como al usar 3D/brújula.
2. Hidrografía (`Río`, `Arroyo`, `Bahía`, etc.) y `210 Vía de ferrocarril` siguen horizontales; demás etiquetas no cambian.
3. Pasan Vitest, typecheck, lint, build y pruebas Python/navegador; el sitio publicado conserva todas las funciones previas.

## Decisiones aprobadas

1. Hidrografía y `210 Vía de ferrocarril` siguen horizontales.
2. Las etiquetas viales se voltean 180° cuando quedarían invertidas para permanecer siempre legibles (`normalizarOrientacion`).
