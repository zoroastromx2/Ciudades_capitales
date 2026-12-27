# Spec Delta: Sonora (Hermosillo) y URL compartible por ciudad — V14

Status: implemented

## Objetivo

- Agregar **Sonora** (capital Hermosillo, carpeta fuente `HERMOSIL`) como sexta ciudad del SIHCA con todas las funciones V1–V13.
- Permitir compartir una URL que abra directamente una ciudad concreta, además de un botón para copiar el enlace de la ciudad activa.

## Ciudad Sonora (`HERMOSIL`)

- Fuente: `EXPORT_GEO/HERMOSIL`, cortes `01`–`08`:
  - 1748 Real Precidio de San Pedro de la Conquista del Pitic
  - 1783 Villa del Pitic
  - 1835, 1895, 1916, 1947, 1966 y 1993 Ciudad de Hermosillo
- CRS `EPSG:32612`; 27,257 rasgos y 2,925 entradas de `buscar.json` tras excluir `bloques_texto`.
- `scripts/build_data.py` incluye la configuración `HERMOSIL` (`nombre: "Sonora"`) con sus dos arcos y 13 polilíneas decorativas del título (`simbolo_arcos` y `simbolo_polilinea_bbox`), excluidas del mapa y estadísticas. Se corrigió `construir_titulo` para aceptar `EN EL AÑO 1895` además de `EN EL AÑO DE 1895`.
- `scripts/build_context.py` genera hillshade y terreno 257×257 desde Copernicus DEM GLO-30; los bounds cruzan los paralelos/meridianos 29°N y 111°W, por lo que se mosaican los tiles `N28_W112`, `N28_W111`, `N29_W112` y `N29_W111`.
- `scripts/build_ciudades.py` añade `HERMOSIL` al final de `ORDEN`; `ciudades.json` queda con las seis ciudades en orden: AGUASCA, MEXICALI, LAPAZ, CAMPECHE, SALTILLO, HERMOSIL.
- El peso total de `web/public` sube a ~40.9 MB (HERMOSIL ~7.7 MB); el límite de prueba se ajusta a 48 MB manteniendo <12 MB por ciudad.

## URL compartible por ciudad

- Formato de enlace: `https://zoroastromx2.github.io/Ciudades_capitales/?ciudad=<slug>`, con slugs legibles derivados de `nombre`:
  - `aguascalientes`, `baja-california`, `baja-california-sur`, `campeche`, `coahuila`, `sonora`.
- `web/lib/urlCiudad.ts` (puro):
  - `slugCiudad(nombre)` normaliza acentos/mayúsculas a slug con guiones.
  - `ciudadDesdeUrl(ciudades, search)` acepta el slug o el `id` de la ciudad sin distinguir mayúsculas (`?ciudad=sonora`, `?ciudad=HERMOSIL`); devuelve `null` si no hay parámetro o no coincide.
  - `urlConCiudad(href, ciudad)` actualiza solo el parámetro `ciudad`, conservando otros parámetros y el hash.
- Al cargar la app se elige la ciudad del parámetro `ciudad` si es válida; si falta o es inválida se usa la primera ciudad (`AGUASCA`).
- La URL se mantiene sincronizada con la ciudad activa mediante `history.replaceState` (incluye el parámetro canónico al cargar la raíz y al cambiar de ciudad con éxito; si la carga falla, permanece la ciudad anterior).
- Botón `#btn-copiar-enlace` junto al selector de ciudad (`Copiar enlace` / `Copiado`): copia la URL canónica de la ciudad activa con `navigator.clipboard.writeText`; si no está disponible, muestra un `prompt` con la URL para copiarla manualmente. Se resetea a `Copiar enlace` al cambiar de ciudad.
- No hay backend ni reescrituras de servidor; funciona en GitHub Pages con `basePath=/Ciudades_capitales`.

## Project Structure

```text
scripts/build_data.py              # configuración HERMOSIL y títulos con/sin "DE"
scripts/build_context.py           # mosaico DEM para HERMOSIL
scripts/build_ciudades.py          # ORDEN con HERMOSIL
web/lib/urlCiudad.ts               # slug, lectura y construcción de URL por ciudad
web/lib/urlCiudad.test.ts          # pruebas Vitest de URL
web/app/page.tsx                   # ciudad inicial desde URL y sincronización
web/components/PanelCortes.tsx     # botón Copiar enlace
web/app/globals.css                # estilos selector + botón
web/public/data/HERMOSIL/          # datos generados (meta, cortes, buscar, hillshade, terreno)
web/public/data/ciudades.json      # índice con HERMOSIL/Sonora
tests/test_data.py                 # valida HERMOSIL, tiles, pesos y totales
tests/test_generadores.py          # configuración y orden de ciudades
tests/test_browser.py              # URL directa ?ciudad=sonora, copiar enlace y cambio de ciudad
```

## Testing Strategy

- **Vitest:** `slugCiudad`, `ciudadDesdeUrl` (slug/id/inválido), `urlConCiudad` (conserva parámetros/hash); pruebas existentes siguen pasando.
- **Datos:** HERMOSIL tiene 8 cortes, capas/estadísticas, búsqueda sin `tabla:"B"`, hillshade/terreno 257×257 y tiles DEM esperados; índice de ciudades incluye Sonora; peso total <48 MB.
- **Navegador:**
  - Abrir `/?ciudad=sonora` muestra selector `HERMOSIL`, año 1748, título del corte, 19 manzanas, mapa Sonora, edificios/terreno visibles y URL canónica `?ciudad=sonora`.
  - Botón `#btn-copiar-enlace` copia una URL con `ciudad=sonora` (clipboard simulado) y muestra `Copiado`.
  - Cambiar a MEXICALI actualiza la URL a `?ciudad=baja-california` y el botón vuelve a `Copiar enlace`; el resto de pruebas V1–V13 sigue pasando.
- **Manual:** abrir enlaces de varias ciudades en pestaña nueva; verificar que Sonora carga con relieve, edificios, búsqueda y ficha.

## Commands

```powershell
$env:SIHCA_SOURCE = "E:\Disco D\IRIS 4.0\2026\SIHCA\EXPORT_GEO"
python scripts\build_data.py --city HERMOSIL
python scripts\build_context.py --out web\public\data\HERMOSIL --cache "%TEMP%\sihca_contexto"
python scripts\build_ciudades.py --out web\public\data

cd web
npm run typecheck
npm run lint
npm test
npm run build
cd ..
python -m unittest discover -s tests -v
```

## Boundaries

- **Always:** conservar todas las funciones V1–V13 en HERMOSIL; URL canónica estable y sin backend; validar parámetro desconocido cayendo a la primera ciudad; excluir `bloques_texto`; ejecutar pruebas/build antes de commit.
- **Ask first:** agregar más ciudades fuera de `HERMOSIL`; cambiar el formato de URL o slugs; agregar rutas estáticas por ciudad.
- **Never:** romper los enlaces existentes sin parámetro (deben seguir abriendo AGUASCA); introducir dependencias o servicios externos; modificar `EXPORT_GEO`.

## Success Criteria

1. Sonora (Hermosillo) aparece en el menú como sexta ciudad y funciona con cortes, relieve, edificios, capas, etiquetas, búsqueda, ficha, fuentes y PWA.
2. Abrir `?ciudad=sonora` (o cualquier slug de ciudad) muestra directamente esa ciudad; cambiar de ciudad actualiza la URL compartible.
3. El botón Copiar enlace copia la URL de la ciudad activa; todas las pruebas pasan y GitHub Pages publica los datos de HERMOSIL.
