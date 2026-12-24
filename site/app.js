(function () {
  'use strict';

  var meta = window.SIHCA_META;
  var $ = function (id) { return document.getElementById(id); };
  var formato = new Intl.NumberFormat('es-MX');
  var formato1 = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 });

  var PALETA = {
    '7': { relleno: '#c76b43', borde: '#8c462a', linea: '#6f5e50', etiqueta: '#3e3128', muestra: '#c76b43' },
    '5': { relleno: '#63a4c9', borde: '#2f76a0', linea: '#2f76a0', etiqueta: '#1d5e83', muestra: '#3f8fbd' },
    '3': { relleno: '#4a8674', borde: '#2c5a4b', linea: '#2c5a4b', etiqueta: '#2c5a4b', muestra: '#4a8674' },
    '6': { relleno: '#a07ab8', borde: '#6f4b86', linea: '#6f4b86', etiqueta: '#7b4a96', muestra: '#8f63aa' },
    '35': { relleno: '#4b4b4b', borde: '#333333', linea: '#333333', etiqueta: '#333333', muestra: '#3a3a3a' },
    'default': { relleno: '#9a9a94', borde: '#666660', linea: '#666660', etiqueta: '#454540', muestra: '#8a8a84' }
  };

  var ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  function esc(texto) {
    return String(texto == null ? '' : texto).replace(/[&<>"']/g, function (c) { return ESCAPES[c]; });
  }

  function paleta(color) {
    return PALETA[String(color)] || PALETA['default'];
  }

  function mostrarEstado(mensaje, esError) {
    var el = $('estado');
    if (!el) return;
    el.textContent = mensaje;
    el.classList.add('visible');
    el.classList.toggle('error', !!esError);
  }

  function ocultarEstado() {
    var el = $('estado');
    if (el) el.classList.remove('visible', 'error');
  }

  if (!meta || !Array.isArray(meta.cortes) || !meta.cortes.length) {
    mostrarEstado('No se encontró data/meta.js. Genera los datos con scripts/build_data.py.', true);
    return;
  }

  var mapa = L.map('mapa', {
    zoomControl: true,
    attributionControl: true,
    minZoom: 9,
    maxZoom: 19,
    zoomSnap: 0.25
  });
  mapa.attributionControl.setPrefix('<span>SIHCA</span>');
  mapa.attributionControl.addAttribution('Datos históricos');
  mapa.createPane('panePoligonos').style.zIndex = 410;
  mapa.createPane('paneLineas').style.zIndex = 420;
  var rendererPol = L.canvas({ pane: 'panePoligonos', padding: 0.5 });
  var rendererLin = L.canvas({ pane: 'paneLineas', padding: 0.5 });
  mapa.fitBounds(meta.bounds, { padding: [24, 24] });
  var zoomRef = mapa.getZoom();
  L.control.scale({ imperial: false, position: 'bottomright' }).addTo(mapa);

  mapa.createPane('paneFondo').style.zIndex = 200;
  mapa.createPane('paneMapaBase').style.zIndex = 250;

  var capaRelieve = null;
  if (window.SIHCA_HILLSHADE) {
    capaRelieve = L.imageOverlay(window.SIHCA_HILLSHADE.url, window.SIHCA_HILLSHADE.bounds, {
      pane: 'paneFondo',
      opacity: 1,
      interactive: false
    });
  }

  var urlMapaBase = (meta && meta.mapaBaseUrl) || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  var capaMapaBase = L.tileLayer(urlMapaBase, {
    pane: 'paneMapaBase',
    maxZoom: 19,
    className: 'capa-mapa-base',
    attribution: 'Mapa base © OpenStreetMap contributors'
  });

  var chkRelieve = $('chk-relieve');
  var chkMapaBase = $('chk-mapa-base');
  var erroresMapaBase = 0;
  var avisoMapaBase = false;
  function mostrarFondo(relieve, mapaBase) {
    if (capaRelieve) {
      if (relieve) capaRelieve.addTo(mapa);
      else mapa.removeLayer(capaRelieve);
    }
    if (mapaBase) capaMapaBase.addTo(mapa);
    else mapa.removeLayer(capaMapaBase);
  }
  capaMapaBase.on('tileerror', function () {
    if (!chkMapaBase || !chkMapaBase.checked) return;
    erroresMapaBase++;
    if (erroresMapaBase >= 3 && !avisoMapaBase) {
      avisoMapaBase = true;
      chkMapaBase.checked = false;
      if (chkRelieve) chkRelieve.checked = !!capaRelieve;
      mostrarFondo(!!capaRelieve, false);
      mostrarEstado('No se pudo cargar el mapa base; se muestra el relieve local.', false);
    }
  });
  if (!capaRelieve && chkRelieve) {
    chkRelieve.disabled = true;
    chkRelieve.checked = false;
  }
  if (chkRelieve && chkMapaBase) {
    chkRelieve.addEventListener('change', function () {
      if (chkRelieve.checked) chkMapaBase.checked = false;
      else chkMapaBase.checked = true;
      mostrarFondo(chkRelieve.checked, chkMapaBase.checked);
    });
    chkMapaBase.addEventListener('change', function () {
      if (chkMapaBase.checked) {
        chkRelieve.checked = false;
        erroresMapaBase = 0;
        avisoMapaBase = false;
      } else {
        chkRelieve.checked = true;
      }
      mostrarFondo(chkRelieve.checked, chkMapaBase.checked);
    });
    mostrarFondo(chkRelieve.checked && !!capaRelieve, chkMapaBase.checked);
  }

  function pxEtiqueta(altura, zoom) {
    // La altura fija el tamaño máximo en pantalla (los títulos 40 se topan a 18).
    // Al acercar ya no crece; al alejar se encoge junto con el mapa (sin mínimo).
    var base = Math.min(altura, 18);
    return base * Math.min(1, Math.pow(2, zoom - zoomRef));
  }

  function cajaEtiqueta(span) {
    // Rectángulo orientado (esquina inferior izquierda = punto de inserción) + AABB.
    var icono = span.parentNode.getBoundingClientRect();
    var x0 = icono.left;
    var y0 = icono.top;
    var w = span.offsetWidth;
    var h = span.offsetHeight;
    var rot = (Number(span.dataset.rotacion) || 0) * Math.PI / 180;
    var cos = Math.cos(rot);
    var sin = Math.sin(rot);
    var locales = [[0, 0], [w, 0], [w, -h], [0, -h]];
    var esquinas = locales.map(function (p) {
      return [x0 + p[0] * cos - p[1] * sin, y0 + p[0] * sin + p[1] * cos];
    });
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    esquinas.forEach(function (p) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[1] > maxY) maxY = p[1];
    });
    return { esquinas: esquinas, minX: minX, minY: minY, maxX: maxX, maxY: maxY };
  }

  function seTraslapan(a, b, margen) {
    // SAT entre dos rectángulos convexos (4 ejes).
    var poligonos = [a.esquinas, b.esquinas];
    for (var p = 0; p < 2; p++) {
      var poli = poligonos[p];
      for (var i = 0; i < 2; i++) {
        var ax = poli[i + 1][0] - poli[i][0];
        var ay = poli[i + 1][1] - poli[i][1];
        var nx = -ay;
        var ny = ax;
        var minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
        for (var k = 0; k < 4; k++) {
          var da = a.esquinas[k][0] * nx + a.esquinas[k][1] * ny;
          if (da < minA) minA = da;
          if (da > maxA) maxA = da;
          var db = b.esquinas[k][0] * nx + b.esquinas[k][1] * ny;
          if (db < minB) minB = db;
          if (db > maxB) maxB = db;
        }
        if (maxA + margen <= minB || maxB + margen <= minA) return false;
      }
    }
    return true;
  }

  function colocarEtiquetas(candidatas) {
    // Greedy por prioridad (altura + tipo de capa), con rejilla espacial para no comparar todas.
    candidatas.sort(function (a, b) {
      var pa = Number(a.span.dataset.prioridad) || 0;
      var pb = Number(b.span.dataset.prioridad) || 0;
      return pb - pa || a.span.textContent.length - b.span.textContent.length;
    });

    var CELDA = 80;
    var MARGEN = 2;
    var celdas = new Map();
    var puestas = [];

    candidatas.forEach(function (item) {
      var caja = item.caja;
      var cx0 = Math.floor(caja.minX / CELDA), cx1 = Math.floor(caja.maxX / CELDA);
      var cy0 = Math.floor(caja.minY / CELDA), cy1 = Math.floor(caja.maxY / CELDA);
      var revisados = new Set();
      var choque = false;
      for (var cx = cx0; cx <= cx1 && !choque; cx++) {
        for (var cy = cy0; cy <= cy1 && !choque; cy++) {
          var clave = cx + ',' + cy;
          var lista = celdas.get(clave);
          if (!lista) continue;
          for (var j = 0; j < lista.length; j++) {
            var idx = lista[j];
            if (revisados.has(idx)) continue;
            revisados.add(idx);
            // Los renglones del título (altura 40) forman un bloque y pueden tocarse entre sí.
            if (item.titulo && puestas[idx].titulo) continue;
            if (seTraslapan(caja, puestas[idx].caja, MARGEN)) { choque = true; break; }
          }
        }
      }
      if (choque) {
        item.span.style.display = 'none';
      } else {
        var n = puestas.length;
        puestas.push(item);
        for (var gx = cx0; gx <= cx1; gx++) {
          for (var gy = cy0; gy <= cy1; gy++) {
            var k = gx + ',' + gy;
            var l = celdas.get(k);
            if (l) l.push(n);
            else celdas.set(k, [n]);
          }
        }
      }
    });
  }

  function actualizarTamanoEtiquetas() {
    var zoom = mapa.getZoom();
    var visibles = [];
    document.querySelectorAll('#mapa .etiqueta-texto').forEach(function (span) {
      var altura = Number(span.dataset.altura) || 7;
      var px = pxEtiqueta(altura, zoom);
      if (px < 0.5) {
        span.style.display = 'none';
        return;
      }
      span.style.display = '';
      span.style.fontSize = px.toFixed(2) + 'px';
      visibles.push(span);
    });

    // Medir todo antes de ocultar para forzar un solo reflow.
    var candidatas = visibles.map(function (span) {
      return { span: span, caja: cajaEtiqueta(span), titulo: (Number(span.dataset.altura) || 7) >= 20 };
    });
    colocarEtiquetas(candidatas);
  }

  mapa.on('zoomend', actualizarTamanoEtiquetas);
  mapa.on('resize', actualizarTamanoEtiquetas);

  var estado = {
    idx: 0,
    idxVisible: 0,
    datos: Object.create(null),
    promesas: Object.create(null),
    grupos: new Map(),
    featuresPorLayer: new Map(),
    capasPorLayer: new Map(),
    visibles: new Set(),
    inicializado: false,
    token: 0,
    reproduciendo: false,
    temporizador: null
  };

  $('eyebrow').textContent = 'SIHCA · ' + meta.ciudad;
  $('rango-anios').textContent = meta.cortes[0].anio + '–' + meta.cortes[meta.cortes.length - 1].anio;
  $('anio-min').textContent = meta.cortes[0].anio;
  $('anio-max').textContent = meta.cortes[meta.cortes.length - 1].anio;
  $('slider').max = String(meta.cortes.length - 1);
  document.title = 'SIHCA · Crecimiento urbano de ' + meta.ciudad;

  function cargarCorte(corte) {
    if (estado.datos[corte]) return Promise.resolve(estado.datos[corte]);
    if (estado.promesas[corte]) return estado.promesas[corte];
    estado.promesas[corte] = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'data/cortes/' + corte + '.js';
      s.async = true;
      s.onload = function () {
        var datos = window.SIHCA_CORTES && window.SIHCA_CORTES[corte];
        if (datos && datos.features) {
          estado.datos[corte] = datos;
          resolve(datos);
        } else {
          reject(new Error('El archivo del corte no tiene datos'));
        }
      };
      s.onerror = function () {
        reject(new Error('No se pudo cargar data/cortes/' + corte + '.js'));
      };
      document.head.appendChild(s);
    }).catch(function (err) {
      delete estado.promesas[corte];
      throw err;
    });
    return estado.promesas[corte];
  }

  function estiloGeom(tipo, capa) {
    var p = paleta(capa.color);
    if (tipo === 'Polygon' || tipo === 'MultiPolygon') {
      return { color: p.borde, weight: 0.9, opacity: 0.85, fillColor: p.relleno, fillOpacity: 0.6 };
    }
    var opciones = { color: p.linea, weight: 1.3, opacity: 0.82 };
    if (String(capa.color) === '35') opciones.dashArray = '5 4';
    return opciones;
  }

  function crearEtiqueta(feature, capa, p, interactiva) {
    var props = feature.properties || {};
    var altura = Number(props.altura) || 7;

    // angulo viene en grados (0..360, sentido matemático); se normaliza para que no quede de cabeza.
    var angulo = ((Number(props.angulo) || 0) % 360 + 360) % 360;
    if (angulo > 90 && angulo < 270) angulo -= 180;
    var rotacion = -angulo;

    var colorCapa = String(capa.color);
    var impulso = (colorCapa === '3' || colorCapa === '5' || colorCapa === '6') ? 3 : (colorCapa === '35' ? 1 : 0);
    var prioridad = altura * 10 + impulso;
    var html = '<span class="etiqueta-texto" data-altura="' + altura + '" data-rotacion="' + rotacion +
      '" data-prioridad="' + prioridad + '" style="color:' + p.etiqueta +
      ';transform:rotate(' + rotacion + 'deg)">' +
      esc(props.etiqueta || capa.nombre) + '</span>';
    return L.marker([feature.geometry.coordinates[1], feature.geometry.coordinates[0]], {
      icon: L.divIcon({ className: 'etiqueta', html: html, iconSize: [0, 0], iconAnchor: [0, 0] }),
      interactive: !!interactiva,
      keyboard: false
    });
  }

  function crearGrupoLayer(layer) {
    if (estado.grupos.has(layer)) return estado.grupos.get(layer);
    var capa = estado.capasPorLayer.get(layer);
    var features = estado.featuresPorLayer.get(layer) || [];
    var grupo = L.layerGroup();
    var poligonos = [];
    var lineas = [];

    features.forEach(function (feature) {
      var props = feature.properties || {};
      var geom = feature.geometry;
      if (!geom) return;
      if (geom.type === 'Point') {
        var marcador = crearEtiqueta(feature, capa, paleta(capa.color), props.tabla === 'R');
        if (props.tabla === 'R') {
          marcador.bindTooltip(esc(capa.nombre + (props.etiqueta ? ' · ' + props.etiqueta : '')), {
            sticky: true,
            direction: 'top',
            className: 'tooltip-sihca',
            opacity: 0.96
          });
        }
        grupo.addLayer(marcador);
      } else if (geom.type === 'Polygon' || geom.type === 'MultiPolygon') {
        poligonos.push(feature);
      } else {
        lineas.push(feature);
      }
    });

    function agregarGeoJSON(featuresGeo, renderer, pane, esPoligono) {
      if (!featuresGeo.length) return;
      var capaGeo = L.geoJSON({ type: 'FeatureCollection', features: featuresGeo }, {
        renderer: renderer,
        pane: pane,
        style: function () { return estiloGeom(esPoligono ? 'Polygon' : 'LineString', capa); },
        interactive: true,
        onEachFeature: function (feature, capaLeaflet) {
          capaLeaflet.bindTooltip(esc(capa.nombre), {
            sticky: true,
            direction: 'top',
            className: 'tooltip-sihca',
            opacity: 0.96
          });
        }
      });
      grupo.addLayer(capaGeo);
    }

    agregarGeoJSON(poligonos, rendererPol, 'panePoligonos', true);
    agregarGeoJSON(lineas, rendererLin, 'paneLineas', false);
    estado.grupos.set(layer, grupo);
    return grupo;
  }

  function renderCorte(corteMeta, datos) {
    estado.grupos.forEach(function (grupo) { mapa.removeLayer(grupo); });
    estado.grupos = new Map();
    estado.featuresPorLayer = new Map();
    estado.capasPorLayer = new Map(corteMeta.capas.map(function (c) { return [c.layer, c]; }));

    datos.features.forEach(function (feature) {
      var props = feature.properties || {};
      if (!estado.capasPorLayer.has(props.layer) || !feature.geometry) return;
      var lista = estado.featuresPorLayer.get(props.layer);
      if (!lista) {
        lista = [];
        estado.featuresPorLayer.set(props.layer, lista);
      }
      lista.push(feature);
    });

    estado.featuresPorLayer.forEach(function (_features, layer) {
      if (estado.visibles.has(layer)) crearGrupoLayer(layer).addTo(mapa);
    });
    actualizarTamanoEtiquetas();
  }

  function actualizarPanel(corteMeta, idx) {
    var titulo = corteMeta.titulo || meta.ciudad;
    var tituloEl = $('titulo-corte');
    tituloEl.textContent = titulo;
    tituloEl.classList.toggle('titulo-largo', titulo.length > 26);
    document.title = 'SIHCA · ' + titulo + ' (' + corteMeta.anio + ')';
    $('anio').textContent = corteMeta.anio;
    $('resumen-anio').textContent = corteMeta.anio;
    $('slider').value = String(idx);
    $('corte-indice').textContent = 'Corte ' + (idx + 1) + ' de ' + meta.cortes.length;
    $('btn-prev').disabled = idx === 0;
    $('btn-next').disabled = idx === meta.cortes.length - 1;

    var st = corteMeta.stats && corteMeta.stats['012'];
    if (st) {
      $('resumen-manzanas').textContent = formato.format(st.n_pol);
      $('resumen-ha').textContent = '· ' + formato1.format(st.area_ha) + ' ha';
    } else {
      $('resumen-manzanas').textContent = '—';
      $('resumen-ha').textContent = '';
    }

    var cont = $('capas');
    cont.replaceChildren();
    $('capas-total').textContent = corteMeta.capas.length + ' capas';

    corteMeta.capas.forEach(function (capa) {
      var stC = (corteMeta.stats && corteMeta.stats[capa.layer]) || { n: 0 };
      var fila = document.createElement('label');
      fila.className = 'capa';
      fila.title = 'layer ' + capa.layer + ' · ' + formato.format(stC.n || 0) + ' rasgos';

      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = estado.visibles.has(capa.layer);
      cb.dataset.layer = capa.layer;
      cb.addEventListener('change', function () {
        if (cb.checked) {
          estado.visibles.add(capa.layer);
          crearGrupoLayer(capa.layer).addTo(mapa);
          actualizarTamanoEtiquetas();
        } else {
          estado.visibles.delete(capa.layer);
          var grupo = estado.grupos.get(capa.layer);
          if (grupo) mapa.removeLayer(grupo);
        }
      });

      var muestra = document.createElement('span');
      muestra.className = 'muestra';
      muestra.style.background = paleta(capa.color).muestra;

      var nombre = document.createElement('span');
      nombre.className = 'capa-nombre';
      nombre.textContent = capa.nombre;

      var cuenta = document.createElement('span');
      cuenta.className = 'capa-n';
      cuenta.textContent = formato.format(stC.n || 0);

      fila.append(cb, muestra, nombre, cuenta);
      cont.append(fila);
    });
  }

  function precargarVecinos(idx) {
    [idx + 1, idx - 1].forEach(function (j) {
      var c = meta.cortes[j];
      if (c && !estado.datos[c.corte]) cargarCorte(c.corte).catch(function () {});
    });
  }

  function irACorte(idx) {
    idx = Math.max(0, Math.min(meta.cortes.length - 1, idx));
    var corteMeta = meta.cortes[idx];
    var token = ++estado.token;
    estado.idx = idx;

    return cargarCorte(corteMeta.corte).then(function (datos) {
      if (token !== estado.token) return;
      if (!estado.inicializado) {
        corteMeta.capas.forEach(function (c) { if (c.activo) estado.visibles.add(c.layer); });
        estado.inicializado = true;
      }
      renderCorte(corteMeta, datos);
      estado.idxVisible = idx;
      actualizarPanel(corteMeta, idx);
      ocultarEstado();
      if (idx === meta.cortes.length - 1) pausar();
      precargarVecinos(idx);
    }).catch(function (err) {
      if (token !== estado.token) return;
      estado.idx = estado.idxVisible;
      $('slider').value = String(estado.idxVisible);
      mostrarEstado('No se pudo cargar el corte ' + corteMeta.anio + ': ' + err.message, true);
    });
  }

  function actualizarBotonPlay() {
    var activo = estado.reproduciendo;
    var b = $('btn-play');
    b.textContent = activo ? '❚❚ Pausar' : '▶ Reproducir';
    b.setAttribute('aria-label', activo ? 'Pausar' : 'Reproducir');
    b.title = activo ? 'Pausar' : 'Reproducir';
  }

  function pausar() {
    estado.reproduciendo = false;
    if (estado.temporizador !== null) {
      clearTimeout(estado.temporizador);
      estado.temporizador = null;
    }
    actualizarBotonPlay();
  }

  function reproducir() {
    if (estado.reproduciendo) {
      pausar();
      return;
    }
    estado.reproduciendo = true;
    actualizarBotonPlay();

    function siguientePaso() {
      if (!estado.reproduciendo) return;
      if (estado.idx >= meta.cortes.length - 1) {
        pausar();
        return;
      }
      irACorte(estado.idx + 1).then(function () {
        if (!estado.reproduciendo) return;
        if (estado.idx >= meta.cortes.length - 1) {
          pausar();
          return;
        }
        estado.temporizador = setTimeout(siguientePaso, 1200);
      });
    }

    if (estado.idx >= meta.cortes.length - 1) {
      irACorte(0).then(function () {
        if (!estado.reproduciendo) return;
        estado.temporizador = setTimeout(siguientePaso, 1200);
      });
    } else {
      estado.temporizador = setTimeout(siguientePaso, 1200);
    }
  }

  $('slider').addEventListener('input', function (e) {
    irACorte(Number(e.target.value));
  });
  $('btn-prev').addEventListener('click', function () { irACorte(estado.idx - 1); });
  $('btn-next').addEventListener('click', function () { irACorte(estado.idx + 1); });
  $('btn-play').addEventListener('click', reproducir);

  irACorte(0);
})();
