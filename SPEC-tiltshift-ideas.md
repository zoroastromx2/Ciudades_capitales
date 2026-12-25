# Spec Delta: Sombras estabilizadas y fachadas procedurales inspiradas en Tiltshift — V6.2

Status: implemented

## Objective

Tomar dos ideas puntuales de [Tiltshift](https://github.com/tiltshift-maps/tiltshift) (MIT) para mejorar la escena 3D actual sin adoptar su SDK, su renderizador completo, su compilador ni sus tiles:

1. **Sombras más estables y baratas:** evitar temblor de bordes y actualizaciones excesivas del mapa de sombras durante gestos de cámara, tomando como referencia `src/gl/light.ts` de Tiltshift (matriz de luz cuantizada en texeles y control de actualización por movimiento/contenido).
2. **Fachadas procedurales más creíbles:** mejorar el shader actual de ventanas con filtrado por derivadas, variación por edificio, ventanas/escaparates por estilo de época y mayor coherencia a distancia, tomando ideas de `src/gl/facades.ts`.

El sitio conserva su arquitectura: Next.js estático, MapLibre + capa custom Three.js, datos JSON por ciudad/corte, 5 ciudades, relieve local Copernicus, edificios simulados y publicación en GitHub Pages.

## Current Behavior

- `web/lib/capa3d.ts` (`mejorarFachadas`, líneas 17-56) añade ventanas con un patrón `fract` simple sobre `vPosLocal` y `vNormalLocal`: todas las épocas comparten proporciones, no hay filtrado cuando la ventana es subpíxel, no hay variación por edificio ni planta baja/escaparates, y el patrón puede parpadear al alejar la cámara.
- `web/lib/capa3d.ts` (`actualizarSol`, líneas 418-446) usa un `DirectionalLight` con `OrthographicCamera` centrada en el centro de la ciudad, sin cuantización en espacio de luz; cuando cambia el zoom se actualiza la clave y se regenera el mapa de sombras. No existe un control equivalente a `ShadowClock` para diferir actualizaciones durante gestos continuos.
- El generador `web/lib/edificios.ts` emite `position`, `normal`, `color` y `cajas`; no hay atributo de fachada por edificio (semilla, base, altura de muros) para el shader.
- No hay archivo de créditos de terceros ni mención a Tiltshift en `README.md`; la licencia del proyecto no incorpora avisos de código adaptado.

## New Behavior

### 1. Sombras estabilizadas (`web/lib/sombra.ts` + `web/lib/capa3d.ts`)

- Crear un módulo puro `web/lib/sombra.ts` con dos piezas inspiradas en `src/gl/light.ts`:
  - `cuantizarCentroLuz(centro, sol, ancho, resolucion)`: construye la base ortonormal de la luz (este/oeste y arriba en el plano perpendicular al sol), calcula el tamaño de texel `2 * ancho / resolucion` y ajusta el centro de la cámara de sombra a múltiplos de texel en espacio de luz. Debe devolver el centro ajustado y la base; el resultado no depende de la cámara ni del orden de frames.
  - `ControlSombra` (equivalente mínimo de `ShadowClock`): recibe `lugar` (ciudad/corte/geometría), `contenido` (versión de malla/terreno) y un reloj inyectable; devuelve `true` cuando toca regenerar el mapa, `false` si el contenido y la celda de luz no cambiaron, y difiere actualizaciones durante movimiento continuo (por ejemplo menos de 100 ms desde la última) para forzar una actualización final al terminar el gesto. Sin `performance.now()` oculto: el tiempo se inyecta para poder probarlo.
- Integrar en `CapaManzanas3D.actualizarSol`:
  - La luz se coloca usando el centro cuantizado en espacio de luz y un radio de sombra estable derivado del mapa visible; el mapa de sombras conserva 1024 px y PCF actuales.
  - Durante zoom/paneo/rotación se limita la regeneración a ~10 Hz y se marca una actualización pendiente; al llegar `moveend`/`pitchend`/fin de zoom se hace la última actualización para que las sombras queden asentadas.
  - Si solo cambia la cámara dentro de la misma celda de luz o no cambia el contenido, no se regenera el mapa.
  - No cambia el número de luces, no se añade postprocesado y no se rompe el fallback sin WebGL.
- Pruebas Vitest nuevas: cuantización estable (dos centros dentro del mismo texel producen la misma matriz/centro), cambio de celda cuando corresponde, base ortonormal, control de contenido/movimiento con reloj falso y actualización final pendiente.

### 2. Fachadas procedurales (`web/lib/fachadas.ts` + `web/lib/edificios.ts` + `web/lib/capa3d.ts`)

- Extraer el GLSL y los parámetros de fachada a `web/lib/fachadas.ts` (función que devuelve el bloque inyectado y las claves de caché del material), manteniendo el material `MeshLambertMaterial` de edificios.
- Agregar a `DatosEdificios` un atributo `fachadas: Float32Array` con un `vec3` por vértice: `(semilla, baseZ, alturaParedes)`; en cubiertas el flag/altura puede ser 0 y el shader las ignora por normal. La semilla deriva del mismo hash determinista del edificio; la base y altura salen de los valores ya calculados en `edificios.ts`.
- Mejorar el shader con ideas adaptadas de `src/gl/facades.ts`:
  - **Antialias por derivadas:** usar `fwidth`/`dFdx-dFdy` sobre las coordenadas métricas de la ventana; cuando la ventana es menor que ~1 píxel, mezclar hacia la cobertura promedio en lugar de seguir dibujando un patrón de alta frecuencia que parpadea.
  - **Variación por edificio:** usar la semilla para variar ligeramente persianas/tono de vidrio y alineación de ventanas; no todas las fachadas idénticas.
  - **Altura de piso visual:** un uniform `uAlturaPiso` (el mismo `alturaPiso` de `DatosEdificios`, que ya escala con la exageración) mantiene las filas de ventanas y la condición de planta baja alineadas con el número real de pisos simulados a cualquier exageración.
  - **Estilo por época:** un uniform entero `uEpoca` (colonial, tradicional, moderno, contemporáneo) actualizado al cambiar de corte/edificios, con proporciones y tratamientos distintos:
    - Colonial/tradicional: ventanas más verticales, marcos/rejillas sencillos y mayor contraste de muro; planta baja con vano más alto cuando aplica.
    - Moderno/contemporáneo: paños de vidrio más anchos, menos marco, variación de tono más fría y mayor continuidad horizontal.
  - **Planta baja/escaparate:** en edificios de 2+ pisos, la planta baja puede tener un vano más alto que los pisos superiores, sobre todo en tradicional/moderno/contemporáneo; sin iluminación nocturna.
  - **Cubiertas:** siguen lisas (sin ventanas); los tejados a dos aguas conservan su color.
  - Sin texturas externas, sin nuevas luces y sin cambiar el número de draw calls; un solo atributo extra por vértice.
- Mantener el filtrado y el patrón en coordenadas métricas locales, no en pantalla, para que no cambien al hacer zoom salvo por el filtro de distancia.
- Pruebas: `edificios.test.ts` verifica longitud/finitud/determinismo del atributo `fachadas` y que las cubiertas no llevan patrón; prueba de navegador comprueba que no hay errores de compilación GLSL y que el mapa sigue funcionando con los estilos/cortes; revisión visual de captura 3D a zoom cercano y lejano.

### 3. Licencia MIT y créditos

- Crear `THIRD_PARTY_NOTICES.md` con el texto completo de la licencia MIT de Tiltshift (`Copyright (c) 2026 Tiltshift contributors`) y una nota breve de qué ideas/código se adaptaron (`src/gl/light.ts` → `web/lib/sombra.ts`, `src/gl/facades.ts` → `web/lib/fachadas.ts`), indicando que Tiltshift no patrocina ni respalda el SIHCA.
- En los archivos adaptados (`web/lib/sombra.ts`, `web/lib/fachadas.ts`) incluir un comentario de cabecera con copyright, licencia MIT y enlace al aviso completo.
- Añadir la referencia en `README.md` y una línea compacta en el pie visible del panel: `Ideas 3D: Tiltshift (MIT)` (además de las atribuciones actuales de Copernicus y OpenStreetMap), sin ocultarla en móvil.
- No se copian tiles, datos, modelos ni código del compilador de Tiltshift; no se añade `@tiltshift-maps/sdk` como dependencia.

## Supuestos

1. Solo se toman **ideas y fragmentos pequeños adaptados** de `src/gl/light.ts` y `src/gl/facades.ts`; no se integra el SDK ni el pipeline de tiles de Tiltshift.
2. El shader sigue siendo diurno; no se implementan luces nocturnas, escaparates iluminados, árboles, agua, rutas ni WebGPU.
3. El atributo `fachadas` añade como máximo ~3 floats por vértice (unos pocos MB en el corte más pesado); se acepta a cambio de fachadas por edificio/estilo.
4. La licencia MIT de Tiltshift permite adaptar código conservando copyright y permiso; las fuentes de datos de Tiltshift tienen sus propios créditos y no se usan.
5. El fallback sin WebGL y el resto de funciones V1–V6.1 se conservan.

## Tech Stack

Sin dependencias nuevas: Three.js (`MeshLambertMaterial.onBeforeCompile`, `DirectionalLightShadow`), GLSL ES 3.0/WebGL2, TypeScript/Vitest y las pruebas de navegador existentes. Python no cambia.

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

## Project Structure

```text
web/lib/sombra.ts              # nuevo: cuantización de luz y control de actualización de sombras
web/lib/sombra.test.ts         # pruebas puras de estabilidad y throttle
web/lib/fachadas.ts            # nuevo: GLSL/parámetros de fachadas por época
web/lib/edificios.ts           # añade atributo fachadas (semilla, baseZ, alturaParedes)
web/lib/edificios.test.ts      # valida el nuevo atributo
web/lib/capa3d.ts              # integra sombra.ts/fachadas.ts y actualiza uEpoca
web/lib/datos.ts / tipos.ts    # sin cambios de esquema de datos
THIRD_PARTY_NOTICES.md         # nuevo: aviso MIT de Tiltshift
README.md                      # créditos y nota de adaptación
tests/test_browser.py          # comprueba pie visible en móvil y ausencia de errores GLSL
```

## Code Style

Mantener TypeScript estricto, funciones puras y comentarios solo donde la decisión no sea evidente:

```ts
export interface ControlSombra {
  debeActualizar(lugar: string, contenido: string, ahoraMs: number, moviendo: boolean): boolean;
  readonly tarde: boolean;
}
```

- El tiempo se inyecta en las pruebas; no usar `Date.now()`/`performance.now()` dentro de la lógica pura.
- El GLSL se mantiene en un string exportado y probado por el navegador; sin plantillas mágicas ni dependencias de terceros nuevas.
- Créditos visibles y aviso MIT completos; no copiar bloques grandes sin adaptar y documentar.

## Testing Strategy

- **Vitest:** `sombra.test.ts` para cuantización, estabilidad entre frames y control de actualizaciones; ampliar `edificios.test.ts` para `fachadas` (longitud `positions.length / 3 * 3`, finitud, determinismo, ceros en cubiertas); mantener las 35 pruebas actuales.
- **Navegador:** comprobar que el shader compila sin errores en `errores_js`, que el mapa sigue interactivo tras cambiar corte/época/exageración, que el pie con créditos es visible en móvil y que no hay nuevas peticiones externas.
- **Manual:** capturas 3D del mismo corte en zoom cercano y lejano antes/después para verificar que no hay parpadeo de ventanas ni temblor de sombras; mover zoom/paneo y confirmar que el mapa de sombras no se regenera en cada frame.

## Boundaries

- **Always:** conservar funcionamiento estático sin claves ni servicios nuevos; mantener las 5 ciudades, 38 cortes y funciones actuales; incluir aviso MIT completo y créditos visibles; probar compilación de shader y build/typecheck/lint/Vitest/unittest; no romper fallback sin WebGL.
- **Ask first:** añadir una dependencia npm; cambiar el esquema de datos JSON o el tamaño del atributo de fachada; copiar más código de Tiltshift del mínimo descrito; cambiar el mapa de sombras a WebGPU o a un renderer propio.
- **Never:** presentar datos o tiles de Tiltshift como propios; usar sus fuentes de datos de EE. UU. para nuestras ciudades históricas; quitar créditos de Copernicus/OSM/Tiltshift; romper el render de edificios simulados o el rendimiento móvil sin medición.

## Success Criteria

1. El mapa de sombras usa un centro cuantizado en espacio de luz y no regenera el mapa completo en cada frame de zoom/paneo; una actualización final ocurre al terminar el gesto, con pruebas unitarias de la lógica.
2. Las fachadas tienen ventanas con filtrado por derivadas (sin parpadeo evidente a distancia), variación por edificio y diferencias visibles entre las 4 épocas; las cubiertas siguen lisas y los shaders compilan sin errores en Chrome headless.
3. No hay nuevos errores JS/GLSL, no se añaden dependencias npm y las 35+ pruebas Vitest y 33+ pruebas Python siguen pasando; build/typecheck/lint y GitHub Actions en success.
4. `THIRD_PARTY_NOTICES.md` contiene la licencia MIT de Tiltshift, los archivos adaptados llevan cabecera de atribución, README y pie móvil muestran el crédito.
5. El sitio sigue siendo 100% estático, sin peticiones de datos a Tiltshift, y conserva todas las funciones actuales.

## Out of Scope (Deferred)

- Integrar `@tiltshift-maps/sdk`, su renderizador WebGL2/WebGPU, su compilador de ciudades o sus tiles.
- Luces nocturnas, ventanas emisivas, interiores, árboles, agua, tráfico, rutas, navegación o búsqueda de Tiltshift.
- Sustituir el pipeline de DEM/terreno o el sistema de etiquetas actual por el de Tiltshift.
- Copiar el shader completo `facades.ts` o su sistema de tiles; solo las ideas descritas.

## Decisiones aprobadas

1. Se añade el atributo `fachadas` de 3 floats por vértice (semilla, base y altura de muros).
2. Sí se incluye planta baja tipo escaparate en edificios de 2+ pisos.
3. El crédito de Tiltshift va solo en `README.md` y `THIRD_PARTY_NOTICES.md`; no se añade al pie del panel.
