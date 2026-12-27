# Spec Delta: retiro de la tabla `bloques_texto` — V8

Status: implemented

## Objetivo

Dejar de considerar `bloques_texto.parquet` en la información del SIHCA:

- Eliminar de los datos ya generados y publicados todos los rasgos provenientes de `bloques_texto` (`properties.tabla === "B"`).
- Recalcular las estadísticas por capa/corte y el índice de búsqueda sin esos rasgos.
- Excluir `bloques_texto` del generador y de cualquier implementación posterior.
- Mantener intactas las demás tablas, capas, etiquetas, búsqueda, edificios, relieve y publicado actual.

## Current Behavior

- `scripts/build_data.py` lee `NN/parquet/bloques_texto.parquet` en `consultar_corte`, arma etiquetas de una línea con `etiqueta_bloque()` y las inserta como features `Point` con `properties.tabla = "B"` dentro de las capas existentes (mismo `layer` de `capas.parquet`).
- `build_data.py` también valida el CRS de `bloques_texto.parquet` en el arranque.
- `bloques_texto` no es una capa independiente: sus puntos se mezclan con `rasgos` (`tabla: "R"`) y `textos` (`tabla: "T"`). En los datos actuales hay 1,249 rasgos `B` repartidos en las 5 ciudades, duplicando o complementando etiquetas de `R`/`T`:

  | Ciudad | Features `B` | Features totales actuales | `buscar.json` actual | Entradas de búsqueda solo-`B` |
  |---|---:|---:|---:|---:|
  | AGUASCA | 394 | 16,616 | 3,276 | 33 |
  | MEXICALI | 94 | 22,850 | 3,974 | 15 |
  | LAPAZ | 321 | 19,054 | 1,786 | 60 |
  | CAMPECHE | 288 | 8,745 | 1,625 | 39 |
  | SALTILLO | 152 | 32,608 | 3,707 | 38 |

- Conteos exactos de `B` por corte:
  - AGUASCA: `01:8, 02:9, 03:17, 04:36, 05:51, 06:54, 07:57, 08:64, 09:98`.
  - MEXICALI: `01:0, 02:11, 03:15, 04:21, 05:23, 06:24`.
  - LAPAZ: `02:5, 03:8, 04:19, 05:30, 08:55, 09:56, 10:69, 11:79`.
  - CAMPECHE: `01:16, 02:30, 03:35, 04:49, 05:49, 06:53, 07:56`.
  - SALTILLO: `01:6, 02:7, 03:12, 04:14, 05:17, 06:24, 07:31, 08:41`.
- Hay etiquetas duplicadas entre `R` y `B` (p. ej. `BARRIO DEL ENCINO` en capa `503`, Aguascalientes 1993: una `R` y una `B`). La búsqueda usa deduplicación por `(texto, capa, corte)` y ya encuentra la copia `R`; al retirar `B` se eliminan solo los nombres que existían exclusivamente en `B`.
- No hay capas completas que dependan solo de `B` (todas las capas de `capas.parquet` conservan rasgos de otras tablas), aunque La Paz corte 03 ya tiene las capas `332` y `734` sin rasgos en los datos actuales; no se altera ese caso.
- `tests/test_generadores.py` prueba `etiqueta_bloque`; `tests/test_data.py` suma `bloques_texto` en la fidelidad contra la fuente y espera `("B", "BARRIO TRIANA")`; `tests/test_browser.py` espera 2 etiquetas en capa `503` de Aguascalientes 1993 (una es `B`). `SPEC.md` (histórico V1) menciona `bloques_texto` como parte del contrato original.

## New Behavior

### 1. Generador (`scripts/build_data.py`)

- Eliminar por completo el bloque que lee `bloques_texto.parquet` y agrega features con `tabla: "B"`.
- Eliminar la función `etiqueta_bloque` y sus imports/constantes si quedan sin uso.
- Quitar `bloques_texto` de la lista de tablas cuya CRS se valida en `main`; el build no debe fallar ni depender de que ese parquet exista, cambie o tenga otro CRS.
- No modificar la lectura de `poligonos`, `polilineas`, `lineas`, `arcos`, `rasgos`, `textos`, `capas.parquet` ni la lógica de títulos, símbolo decorativo, CRS, búsqueda o publicación atómica.
- Resultado: ningún feature generado tendrá `properties.tabla === "B"`; las etiquetas `R`/`T` existentes se conservan; `stats` y `buscar.json` se calculan solo con los rasgos restantes.

### 2. Datos publicados (`web/public/data`)

- Regenerar las 5 ciudades con `build_data.py` para escribir de nuevo `cortes/*.json`, `meta.json` y `buscar.json` sin rasgos `B`.
- Conservar sin regenerar `hillshade*`, `terreno.json`, `ciudades.json` y sus archivos de relieve; `build_data.py` mantiene esos archivos al publicar el directorio de la ciudad.
- Verificar que el resultado esperado sea:
  - 0 features con `tabla == "B"` en los 38 cortes.
  - Features totales: AGUASCA 16,222; MEXICALI 22,756; LAPAZ 18,733; CAMPECHE 8,457; SALTILLO 32,456 (1,249 menos en total).
  - `buscar.json` sin entradas solo-`B` (aprox. 3,243 / 3,959 / 1,726 / 1,586 / 3,669 entradas por ciudad).
  - Estadísticas `n`, `n_point` y `n` por capa/corte recalculadas y coherentes con los rasgos del JSON.
  - Las capas y sus nombres en `meta.json` se conservan tal como vienen de `capas.parquet`; no se eliminan capas del panel.
- El cambio se publica al hacer commit y push a `main` (GitHub Pages reconstruye con los JSON nuevos). No se reescribe el historial de git por defecto.

### 3. Frontend

- No requiere cambios funcionales: `buscar.json`, etiquetas, búsqueda y contadores del panel consumen los JSON regenerados y dejan de ver `B` automáticamente.
- Mantener búsqueda (`barrio del encino` sigue disponible vía `R`), ficha, fuentes, PWA y render 3D sin cambios.

### 4. Pruebas y documentación

- `tests/test_generadores.py`: retirar `test_etiqueta_bloque`; conservar la prueba de `grados()` (textos de una línea) y agregar una comprobación de que el generador no referencia `bloques_texto`/`etiqueta_bloque` si aplica.
- `tests/test_data.py`:
  - Agregar aserción en todos los cortes de las 5 ciudades: ningún feature con `properties.tabla == "B"`.
  - Retirar el bloque de fidelidad que suma `bloques_texto.parquet` a los conteos esperados; la fidelidad debe comparar contra las demás tablas y pasar sin `B`.
  - Actualizar `test_etiquetas_y_angulo_en_grados`: quitar la expectativa de `("B", "BARRIO TRIANA")`; conservar etiquetas `T`/`R` y ángulos.
  - Conservar/ajustar la validación de `buscar.json`; `BARRIO DEL ENCINO` 1993 capa `503` sigue existiendo por `R`.
- `tests/test_browser.py`: actualizar el conteo esperado de etiquetas de capa `503` en Aguascalientes 1993 de 2 a 1 (solo queda la de `R`) manteniendo la visibilidad de `BARRIO DEL ENCINO`; verificar búsqueda y demás flujos sin cambios.
- `README.md`: agregar esta spec a la lista de especificaciones y dejar claro que `bloques_texto` ya no forma parte de los datos.
- `SPEC.md`: agregar una nota histórica de que `bloques_texto` fue retirado en V8 (el resto del documento permanece como referencia V1).
- `SPEC-eliminar-bloques-texto.md`: pasar a `Status: implemented` al completar.

## Commands

```powershell
# Regenerar las 5 ciudades sin bloques_texto (requiere SIHCA_SOURCE)
$env:SIHCA_SOURCE = "E:\Disco D\IRIS 4.0\2026\SIHCA\EXPORT_GEO"
python scripts\build_data.py --city AGUASCA
python scripts\build_data.py --city MEXICALI
python scripts\build_data.py --city LAPAZ
python scripts\build_data.py --city CAMPECHE
python scripts\build_data.py --city SALTILLO

# Verificar que no queden rasgos B y que hillshade/terreno sigan presentes
python -c "import json,pathlib; root=pathlib.Path('web/public/data'); ..."

# Frontend y pruebas completas
cd web
npm run typecheck
npm run lint
npm test
npm run build
cd ..
$env:SIHCA_SOURCE = "E:\Disco D\IRIS 4.0\2026\SIHCA\EXPORT_GEO"
python -m unittest discover -s tests -v
```

## Project Structure

```text
scripts/build_data.py              # sin lectura de bloques_texto ni etiqueta_bloque
web/public/data/<LOCALIDAD>/       # cortes/*.json, meta.json y buscar.json regenerados sin B
tests/test_generadores.py          # sin prueba de etiqueta_bloque; conserva grados
tests/test_data.py                 # valida ausencia de B, stats, búsqueda y fidelidad sin B
tests/test_browser.py              # ajusta conteo de etiquetas capa 503 (1)
README.md                          # agrega V8 y aclara retiro de bloques_texto
SPEC.md                            # nota histórica del retiro
SPEC-eliminar-bloques-texto.md     # esta especificación
```

## Testing Strategy

- **Datos:** verificar en los 5×38 cortes que `properties.tabla` nunca es `"B"`; comprobar totales esperados, que no existan estadísticas infladas por `B` y que `buscar.json` no contenga entradas provenientes solo de `B`; confirmar que `meta.json` conserva capas y que `hillshade*`/`terreno.json` no cambiaron.
- **Generadores:** `grados()` sigue pasando; `scripts/build_data.py` no contiene referencias a `bloques_texto` ni `etiqueta_bloque` (prueba de regresión o grep en CI).
- **Fidelidad:** con `SIHCA_SOURCE`, los conteos por capa/familia y áreas coinciden con las tablas fuente permitidas (sin leer `bloques_texto`).
- **Navegador:** los flujos actuales siguen pasando; capa `503` en Aguascalientes 1993 muestra 1 etiqueta (`BARRIO DEL ENCINO` de `R`) y la búsqueda lo encuentra.
- **Publicado:** tras el deploy, comprobar en `https://zoroastromx2.github.io/Ciudades_capitales/data/...` que los JSON publicados no contienen `"tabla":"B"` y que `buscar.json` responde sin las entradas retiradas.

## Boundaries

- **Always:** eliminar `bloques_texto` de todos los datos actuales generados/publicados; mantener las demás tablas y capas; conservar relieve/terreno y todas las funciones V1–V7; ejecutar typecheck/lint/Vitest/unittest/build antes de commit.
- **Ask first:** eliminar o renombrar capas del catálogo `capas.parquet` que queden sin rasgos; reescribir el historial de git para purgar commits anteriores; modificar archivos fuente de `EXPORT_GEO`.
- **Never:** volver a leer `bloques_texto.parquet` en el generador o en tests de fidelidad; presentar `B` como dato válido en nuevas implementaciones; perder `R`/`T` o el resto de las etiquetas.

## Success Criteria

1. Los 38 cortes de las 5 ciudades no contienen ningún feature con `tabla: "B"` y los totales/estadísticas coinciden con los rasgos restantes.
2. `buscar.json` se regenera sin entradas exclusivas de `bloques_texto` y la búsqueda/las etiquetas existentes siguen funcionando.
3. `scripts/build_data.py` ya no lee ni valida `bloques_texto`; las pruebas de generadores, datos, fidelidad y navegador pasan.
4. El sitio publicado en GitHub Pages sirve los datos nuevos sin `bloques_texto` y sin romper el resto de la aplicación.

## Decisiones por defecto / fuera de alcance

- Se limpia la rama actual y el sitio publicado; no se reescribe el historial de git (si se requiere purga histórica, es una tarea aparte).
- No se toca `EXPORT_GEO` ni `capas.parquet`; `bloques_texto` simplemente se ignora.
- No se eliminan capas del panel aunque alguna quede sin rasgos en un corte (caso ya existente en La Paz 03).
