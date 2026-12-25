# Spec delta V5: menú de ciudades y datos por localidad

## Alcance

- El sitio conserva todas las funciones de la V4 (cortes, manzanas 3D, relieve, capas y etiquetas) y añade un selector de ciudad.
- Ciudades publicadas: `AGUASCA` (Aguascalientes, 9 cortes 1575–1993) y `MEXICALI` (etiqueta de menú «Baja California», 6 cortes 1902–1993).
- La ciudad inicial es la primera del índice (`AGUASCA`).

## Datos

```text
web/public/data/
  ciudades.json            # [{"id":"AGUASCA","nombre":"Aguascalientes"}, ...]
  AGUASCA/                 # meta.json, cortes/NN.json, hillshade*.webp/.json, terreno.json
  MEXICALI/                # misma estructura
```

- `meta.json`, los cortes, el relieve y el terreno viven bajo `data/<localidad>/`; el frontend arma las rutas con `encodeURIComponent(localidad)`.
- `scripts/build_ciudades.py` genera `ciudades.json` a partir de las carpetas con `meta.json` y valida que `meta.localidad` coincida con el nombre de la carpeta.
- `scripts/build_data.py --city <LOCALIDAD>` escribe por defecto en `web/public/data/<LOCALIDAD>`.
- Para `MEXICALI` no se excluyen símbolos decorativos de `AGUASCA`; los textos del layer `012` siguen siendo el título del corte y no se dibujan. Si un layer cambia de color entre cortes, el catálogo global conserva el color más reciente y cada corte mantiene el suyo.

## Interfaz y estado

- El panel muestra un `<select id="selector-ciudad">` con las ciudades del índice.
- Al cambiar de ciudad se cancelan cargas de corte en vuelo, se limpia la caché de cortes, se reinicia el corte a 0, se reemplazan metadatos/relieve/terreno y se remonta el mapa con los nuevos `bounds`.
- Si la carga de una ciudad falla y ya había una ciudad cargada, el selector vuelve a ella, se muestra el error y el mapa anterior permanece.
- Las preferencias de vista (exageración, exageración del relieve, vista 3D, mapa base) se conservan al cambiar de ciudad.
- El nombre accesible del mapa usa `meta.ciudad` y las URLs de hillshade apuntan a la carpeta de la localidad activa.
