# Spec Delta: etiquetas de vialidad, hidrografía y ferrocarril sin rotación al girar el mapa — V10

Status: implemented (vialidad reemplazada por V11 `SPEC-calles-angulo-mapa.md`; hidrografía y ferrocarril siguen horizontales)

## Objetivo

Las etiquetas de **calles/vialidades, hidrografía y vía de ferrocarril** deben permanecer horizontales y legibles en pantalla, sin girar al rotar/inclinar el mapa ni heredar el `angulo` inclinado del dato fuente. El resto de las etiquetas (barrios, equipamientos, etc.) conserva su comportamiento actual.

## Current Behavior

- `web/lib/etiquetas.ts` calcula para **todas** las etiquetas puntuales:
  - `rotacion: normalizarRotacion(props.angulo)` (grados normalizados para que el texto no quede de cabeza).
  - `cajaEtiqueta(x, y, ancho, alto, rotacion)` usa esa misma rotación para la colisión.
- `web/components/Mapa3D.tsx` aplica en el DOM `translate(x, y) rotate(dato.rotacion) translateY(-100%)`; la rotación es fija por etiqueta y no cambia con `map.getBearing()`.
- En los datos, casi todas las etiquetas con `angulo != 0` son de vialidad: `200 Calle` (11,143 en las 5 ciudades), `204 Avenida` (2,328), `20I Cerrada` (492), `20H Callejón` (235), `201 Carretera` (131), `208 Calzada` (120), `20A Andador` (119), `203 Boulevard` (118), `20J Prolongación` (83), `202 Camino` (61), `206 Circuito` (57), `209 Paseo` (40), `20B Terracería` (37), `20G Brecha` (34), `205 Periférico` (9) y `20D Puente` (2). También hay ángulos en hidrografía (`102 Arroyo`, `101 Río`, `113 Bahía`, `230 Canal de desagüe`, etc.) y algunos otros puntos.
- Resultado actual: al activar `Calle` (capa `200`, apagada por defecto) las etiquetas aparecen inclinadas según `angulo`; al girar el mapa las etiquetas quedan fijas en pantalla con esa inclinación, desalineadas respecto a las calles giradas y visualmente "giradas"/difíciles de leer (ver captura de referencia).

## New Behavior

### 1. Detección de capas horizontales

- Añadir en `web/lib/etiquetas.ts` una función pura `esCapaHorizontal(layer: string): boolean` con:
  - **Vialidad:** `200, 201, 202, 203, 204, 205, 206, 208, 209, 20A, 20B, 20D, 20G, 20H, 20I, 20J` (`Calle`, `Carretera`, `Camino`, `Boulevard`, `Avenida`, `Periférico`, `Circuito`, `Calzada`, `Paseo`, `Andador`, `Terracería`, `Puente`, `Brecha`, `Callejón`, `Cerrada`, `Prolongación`).
  - **Hidrografía:** `100, 101, 102, 105, 112, 113, 115, 220, 221, 222, 224, 225, 22A, 230` (`Cuerpos de agua`, `Río`, `Arroyo`, `Manantial`, `Golfo`, `Bahía`, `Ría`, `Presa`, `Canal`, `Dique`, `Estanque`, `Pozo`, `Planta potabilizadora`, `Canal de desagüe`).
  - **Ferrocarril:** `210` (`Vía de ferrocarril`).
- No depende de datos nuevos ni de `meta.json`; es una lista estable de códigos del SIHCA. `20K` (`Faro`) y otras capas no listadas no se consideran horizontales.

### 2. Etiquetas horizontales

- En `construirEtiquetas`, si `esCapaHorizontal(props.layer)` es verdadero, `rotacion` debe ser **0** (ignorar `props.angulo`), tanto en `EtiquetaDato.rotacion` como en la caja de colisión (`cajaEtiqueta` recibe 0).
- `Mapa3D` omite `rotate(...)` cuando la rotación es 0; la etiqueta queda horizontal en pantalla y no cambia de orientación al cambiar `bearing`/`pitch` del mapa. Cada etiqueta DOM expone `data-layer` para pruebas.
- El ancla, tamaño (`altura`/zoom), color, prioridad y texto no cambian.
- Al girar el mapa, las etiquetas horizontales se reposicionan con su punto geográfico como hasta ahora, pero permanecen horizontales; la colisión sigue funcionando (cajas ya sin rotación) y se recalcula tras `moveend`.
- Las etiquetas de capas no horizontales (barrios, equipamientos, etc.) mantienen exactamente su comportamiento actual: `normalizarRotacion(props.angulo)` y rotación fija en pantalla; no se agrega compensación por `bearing` a ninguna etiqueta.

### 3. Sin cambios en datos ni render 3D

- No se modifican JSON, `meta.json`, `buscar.json`, generador, edificios, relieve ni capas.
- No se cambian los colores/prioridades de etiquetas ni la visibilidad por defecto de `Calle` (sigue apagada por defecto).

## Supuestos

1. "Las calles" se refiere a las etiquetas de las capas de vialidad del SIHCA; no a la geometría de líneas ni a edificios.
2. Las etiquetas de hidrografía y ferrocarril también quedan horizontales; barrios, equipamientos y demás capas conservan su rotación por `angulo`.
3. Basta con que estas etiquetas sean horizontales en pantalla; no se requiere que sigan la dirección de la calle o del cauce.

## Project Structure

```text
web/lib/etiquetas.ts          # esCapaHorizontal() y rotacion 0 para vialidad/hidrografía/ferrocarril
web/lib/etiquetas.test.ts     # pruebas de capas horizontales y no horizontales
web/components/Mapa3D.tsx     # omite rotate cuando es 0 y expone data-layer en etiquetas
tests/test_browser.py         # etiquetas horizontales antes/después de girar el mapa
SPEC-calles-horizontales.md   # esta especificación
```

## Testing Strategy

- **Vitest:**
  - `esCapaHorizontal` verdadero para vialidad (`200`, `204`, `201`, `20A`, `20I`, `20J`), hidrografía (`100`, `101`, `102`, `112`, `113`, `221`, `230`) y `210`; falso para `3A0`, `503`, `20K`, `500`, `50B`, `012`.
  - `construirEtiquetas` con puntos de capa `200`, `101`, `210` y `angulo != 0` devuelve `rotacion === 0`; un punto de capa `503` con `angulo: 100` conserva `rotacion === 80`.
  - `cajaEtiqueta(..., 0)` sigue detectando traslapes; las pruebas actuales de etiquetas no horizontales siguen pasando.
- **Navegador:**
  - En Aguascalientes 1993, activar capas `200` (Calle), `101` (Río) y `210` (Vía de ferrocarril) desde el panel de capas; esperar etiquetas.
  - Comprobar que todas las etiquetas de esas capas tienen transform sin `rotate(...)`; tras rotar el mapa con arrastre derecho, siguen sin rotación y cambian de posición de ancla, sin errores JS.
  - Resto del flujo (búsqueda, ficha, fuentes, PWA, capas, 3D, relieve) sigue pasando.
- **Manual:** activar Calle/Río, girar con botón derecho/brújula y en 3D; verificar legibilidad y colisiones; probar zoom y móvil.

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

- **Always:** mantener horizontales las etiquetas de vialidad, hidrografía y ferrocarril, sin rotación por `angulo` ni por `bearing`; conservar el resto de las etiquetas y todas las funciones V1–V9; ejecutar pruebas y build antes de commit.
- **Ask first:** hacer horizontales también etiquetas de barrios/equipamientos u otras capas no incluidas; cambiar la prioridad/colisión de etiquetas; agregar controles de orientación de etiquetas.
- **Never:** modificar datos/JSON, alturas, edificios o relieve; romper la colisión o el rendimiento de etiquetas; introducir dependencias nuevas.

## Success Criteria

1. Las etiquetas de vialidad, hidrografía y vía de ferrocarril se dibujan horizontales y permanecen horizontales al girar el mapa.
2. Las etiquetas no incluidas conservan su rotación actual y la colisión/prioridad siguen funcionando.
3. Pasan Vitest, typecheck, lint, build y las pruebas Python/navegador; el sitio publicado conserva todas las funciones previas.

## Decisiones aprobadas

1. También se incluyen las etiquetas de hidrografía (`Río`, `Arroyo`, `Bahía`, `Golfo`, `Canal`, etc.) como horizontales.
2. Se incluye `210 Vía de ferrocarril` como etiqueta horizontal.
