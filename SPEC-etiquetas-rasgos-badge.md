# Spec Delta: etiquetas de rasgos con estilo de insignia — V15

Status: implemented

## Objetivo

Usar el campo `nombre` de la capa de rasgos (`tabla: "R"`) como texto de etiqueta y mostrarlo con un estilo de **insignia oscura con texto blanco, tallo y punto de anclaje**, como en las imágenes de referencia (`Teatro Morelos`, `Catedral`, `Palacio`, `La Exedra`), extendiéndolo a los puntos de equipamiento de otras tablas (capas de color `3`); el resto de etiquetas (calles, hidrografía, ferrocarril, textos de vialidad) se mantiene como está.

## Current Behavior

- `scripts/build_data.py` ya lee `rasgos.parquet` y arma `etiqueta = nombre or concepto or clave_r`, guardando `properties.tabla = "R"`. En los datos actuales todos los rasgos tienen `etiqueta` no vacía; no hace falta regenerar JSON para usar `nombre`.
- `web/lib/etiquetas.ts` construye todas las etiquetas iguales (`texto`, `layer`, `color`, `altura`, `rotacion`, `giraConMapa`, `prioridad`), sin distinguir si vienen de `rasgos` (`tabla === "R"`).
- `web/components/Mapa3D.tsx` crea cada etiqueta como `<span class="etiqueta-mapa">` con texto del color de la capa y `text-shadow`, anclada en la esquina inferior izquierda del texto (`translate(x,y) rotate(ang) translateY(-100%)`). No hay fondo, borde, tallo ni punto de anclaje.
- La colisión (`cajaEtiqueta`) y la oclusión 3D (`muestrearCajaEtiqueta`/`estaOcluidaEtiqueta`) asumen ese rectángulo anclado abajo-izquierda; en 2D no hay oclusión, en 3D se oculta la etiqueta si su caja queda sobre edificio/terreno/horizonte.
- Las etiquetas de vialidad conservan el ángulo de `angulo` y giran con el mapa (V11); hidrografía/ferrocarril son horizontales (V10/V11); los textos de calle son texto plano coloreado.

## New Behavior

### 1. Datos y detección

- Se conserva `etiqueta` generada desde `rasgos.nombre` (con fallback actual `concepto`/`clave_r`); no se modifica el esquema JSON ni el generador.
- `esPuntoInsignia(props, colorCapa)` en `web/lib/etiquetas.ts` devuelve `true` para:
  - todos los rasgos (`properties.tabla === "R"`);
  - puntos de equipamiento de otras tablas, es decir, etiquetas puntuales de capas con color `3` (`Mercado`, `Palacio nacional`, `Baluarte`, `Alameda`, `Muelle`, etc.).
- `construirEtiquetas` añade a `EtiquetaDato` el indicador `esInsignia`.
- Las etiquetas de insignia:
  - usan `etiqueta` como texto (normalizado de espacios);
  - son **horizontales** (`rotacion = 0`, `giraConMapa = false`), sin ángulo de calle ni giro con el mapa;
  - conservan el color de capa como color de acento del punto, no como color del texto;
  - reciben prioridad sobre las etiquetas de texto: `prioridadEtiqueta + BONO_PRIORIDAD_INSIGNIA` (`1000`), manteniendo el orden por altura/color entre insignias.

### 2. Estilo visual de insignia

- Clase DOM específica `etiqueta-mapa etiqueta-insignia` con `data-tipo="insignia"`; se conservan `data-layer`, `data-rotacion-base` y `data-oculta`.
- Apariencia implementada:
  - píldora rectangular redondeada de fondo oscuro (`rgba(31, 35, 38, 0.94)`), texto blanco `#fff`, `font-weight: 700`, una línea, `white-space: nowrap`, padding `4px 9px`, `border-radius: 7px`, sombra suave; sin `text-shadow`.
  - texto `10–14px`: escala con `altura`/zoom (`tamanoEtiqueta + 5px`) con mínimo `10px` y máximo `14px`.
  - **punto de anclaje** circular en la coordenada exacta del punto (anillo blanco de `2px` con relleno del color de acento de la capa, `8px` de diámetro) unido a la base de la píldora por un **tallo** vertical de `12px` (pseudo-elementos `::before`/`::after`).
  - la píldora queda **centrada horizontalmente** sobre el punto y elevada `12px` (`translate(-50%, -100%) translateY(-12px)`); el texto no rota.
  - el acento se pasa con la variable CSS `--acento-etiqueta` desde `paletaCapa(capa.color).etiqueta`.
- Las etiquetas no-rasgo conservan exactamente el estilo, rotación y comportamiento actuales (texto plano coloreado con sombra, calles con ángulo/giro V11, hidrografía/ferrocarril horizontales).
- Los colores de acento usan `paletaCapa(capa.color).etiqueta`/`muestra` ya existentes; sin nuevos assets ni dependencias.

### 3. Colisión, oclusión y render

- Se adaptó el rectángulo de colisión y de muestreo de oclusión para las insignias:
  - `cajaEtiquetaInsignia(x, y, ancho, alto)` centra la píldora en `x`, la eleva `12px` e incluye el radio del punto (`4px`);
  - `muestrearInsignia(x, y, ancho, alto)` muestrea píldora+tallo+punto (rejilla 3–5 × 4);
  - en 3D se sigue ocultando la etiqueta completa si alguna muestra de la insignia queda sobre edificio, terreno o horizonte (V13); en 2D no hay oclusión.
- El tamaño real de la píldora (`offsetWidth`/`offsetHeight`) se usa para colisión/oclusión como hasta ahora, una vez aplicado el padding CSS; el tallo/punto no debe descolocar el ancla del punto geográfico.
- Mantener zoom/colisión/prioridad, `data-oculta` y el resto de etiquetas; sin cambios en búsqueda, ficha, PWA, edificios ni relieve.

## Supuestos

1. El estilo de insignia aplica a todos los rasgos (`tabla: "R"`) y a puntos de equipamiento de otras tablas (capas de color `3`), no a textos de calles ni a etiquetas de hidrografía/barrios.
2. `rasgos.nombre` ya llega como `etiqueta` en los JSON; los rasgos sin nombre siguen usando el fallback actual.
3. Las insignias son texto DOM horizontal (no giran con el mapa) y mantienen la oclusión 3D completa de V13.

## Project Structure

```text
web/lib/etiquetas.ts          # esPuntoInsignia, rotacion 0, prioridad; cajaEtiquetaInsignia
web/lib/etiquetas.test.ts     # pruebas de insignias (rasgos/equipamiento) vs etiquetas normales
web/lib/oclusion.ts           # muestrearInsignia para oclusión 3D
web/lib/oclusion.test.ts      # pruebas de muestreo de insignia/oclusión
web/components/Mapa3D.tsx     # clase/data-tipo, anclaje centrado y transform para insignias
web/app/globals.css           # estilos .etiqueta-insignia, píldora, tallo y punto
tests/test_browser.py         # insignia de rasgo y de equipamiento, horizontal y estilos
SPEC-etiquetas-rasgos-badge.md # esta especificación
```

## Testing Strategy

- **Vitest:**
  - `esPuntoInsignia` verdadero para `tabla: "R"` y para capas de color `3`; falso para calles/hidrografía.
  - `construirEtiquetas` marca `esInsignia`, usa `etiqueta` normalizada, `rotacion === 0` y `giraConMapa === false`; una etiqueta de calle sigue con su rotación/giro.
  - Prioridad de insignia mayor que una etiqueta de calle de altura mayor; caja y muestreo de insignia cubren píldora+tallo+punto.
- **Navegador:**
  - Aguascalientes 1993, capas `503` (rasgo) y `200` (calle): `.etiqueta-insignia` con texto `BARRIO DEL ENCINO`, fondo oscuro, texto blanco, borde redondeado, tallo y punto; horizontal y sin rotación al girar el mapa; las calles siguen como texto plano.
  - Campeche 1993, capa `330` (equipamiento de `textos`, color `3`): aparece insignia con `BALUARTE...`, confirmando que aplica a otras tablas.
  - Resto de pruebas V1–V14 pasan sin errores JS.
- **Manual:** revisar captura de insignias en Aguascalientes 1993; comparar con las imágenes de referencia; revisar zoom, colisiones, móvil y varias capas de rasgos/equipamiento.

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

- **Always:** usar `nombre`/`etiqueta` como texto; aplicar insignia a `tabla: "R"` y puntos de equipamiento de otras tablas (color `3`); mantener V11/V13 y colisión/oclusión; texto DOM accesible y sin dependencias; ejecutar pruebas/build antes de commit.
- **Ask first:** aplicar insignias a textos de calles/hidrografía/barrios; mostrar solo un subconjunto de rasgos; añadir iconos/imágenes a la insignia; cambiar el esquema de datos.
- **Never:** modificar JSON/generador sin necesidad; romper la orientación/giro de calles o la ocultación 3D; introducir assets externos.

## Success Criteria

1. Las etiquetas de rasgos y de equipamiento de otras tablas usan su `nombre`/`etiqueta` y se ven como insignias oscuras horizontales con texto blanco, tallo y punto de anclaje, similares a las imágenes.
2. Las etiquetas de calles y demás capas mantienen su estilo y comportamiento actuales; colisión y oclusión 3D siguen funcionando.
3. Pasan Vitest, typecheck, lint, build y pruebas Python/navegador; el sitio publicado no requiere regenerar datos.

## Decisiones aprobadas

1. La insignia aplica también a los puntos de equipamiento de otras tablas (capas de color `3`).
2. Las insignias tienen prioridad sobre las etiquetas de texto de calle al colisionar (`BONO_PRIORIDAD_INSIGNIA = 1000`).
