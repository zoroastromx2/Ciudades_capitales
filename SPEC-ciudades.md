# Spec delta V5: menú de ciudades y datos por localidad

## Alcance

- El sitio conserva todas las funciones de la V4 (cortes, manzanas 3D, relieve, capas y etiquetas) y añade un selector de ciudad.
- Ciudades publicadas, en orden de menú:
  1. `AGUASCA` — Aguascalientes, 9 cortes 1575–1993.
  2. `MEXICALI` — Baja California, 6 cortes 1902–1993.
  3. `LAPAZ` — Baja California Sur, 8 cortes 1886–1993.
  4. `CAMPECHE` — Campeche, 7 cortes 1658–1993.
  5. `SALTILLO` — Coahuila, 8 cortes 1835–1993.
- La ciudad inicial es la primera del índice (`AGUASCA`).
- El orden del menú se define en `scripts/build_ciudades.py` (`ORDEN`); las ciudades no listadas se agregan al final por id.

## Datos

```text
web/public/data/
  ciudades.json            # [{"id":"AGUASCA","nombre":"Aguascalientes"}, ...]
  AGUASCA/                 # meta.json, cortes/NN.json, hillshade*.webp/.json, terreno.json
  MEXICALI/                # misma estructura
  LAPAZ/
  CAMPECHE/
  SALTILLO/
```

- `meta.json`, los cortes, el relieve y el terreno viven bajo `data/<localidad>/`; el frontend arma las rutas con `encodeURIComponent(localidad)`.
- `scripts/build_ciudades.py` genera `ciudades.json` a partir de las carpetas con `meta.json` y valida que `meta.localidad` coincida con el nombre de la carpeta.
- `scripts/build_data.py --city <LOCALIDAD>` escribe por defecto en `web/public/data/<LOCALIDAD>`.
- Los textos del layer `012` siguen siendo el título del corte y no se dibujan. El símbolo decorativo del título (2 arcos + 13 líneas, 15 rasgos por corte) se excluye en las ciudades que lo contienen: `AGUASCA`, `LAPAZ`, `CAMPECHE` y `SALTILLO`; en algunas ciudades y cortes sus líneas vienen en `polilineas.parquet` y en otros en `lineas.parquet`, por lo que ambas tablas aplican la misma bbox de exclusión. `MEXICALI` no tiene ese símbolo. Los arcos pequeños que no coinciden con los dos arcos del símbolo se conservan como rasgos normales.
- `LAPAZ` no tiene símbolo decorativo en el corte `04` (1932).
- Si un layer cambia de color entre cortes, el catálogo global conserva el color más reciente y cada corte mantiene el suyo.

## Relieve y DEM

- `build_context.tiles_dem(bounds, pad)` devuelve todos los tiles Copernicus GLO-30 de 1° que cubren el área (p. ej. `SALTILLO` cruza el meridiano 101°W y usa `N25_W102` + `N25_W101`).
- `build_context.py` descarga los tiles y los une por ventanas sobre una rejilla alineada a píxeles antes de calcular hillshade y terreno; `tile_dem` se conserva para el caso de un solo tile y falla si el área cruza más de uno.

## Interfaz y estado

- El panel muestra un `<select id="selector-ciudad">` con las ciudades del índice.
- Al cambiar de ciudad se cancelan cargas de corte en vuelo, se limpia la caché de cortes, se reinicia el corte a 0, se reemplazan metadatos/relieve/terreno y se remonta el mapa con los nuevos `bounds`.
- Si la carga de una ciudad falla y ya había una ciudad cargada, el selector vuelve a ella, se muestra el error y el mapa anterior permanece.
- Las preferencias de vista (exageración, exageración del relieve, vista 3D, mapa base) se conservan al cambiar de ciudad.
- El nombre accesible del mapa usa `meta.ciudad` y las URLs de hillshade apuntan a la carpeta de la localidad activa.
