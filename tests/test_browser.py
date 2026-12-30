import functools
import http.server
import json
import os
import shutil
import subprocess
import tempfile
import threading
import time
import unittest
import urllib.request
from pathlib import Path

try:
    import websocket
    HAY_WEBSOCKET = True
except ImportError:
    HAY_WEBSOCKET = False

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
SITE = WEB / "out"
PREFIJO_BASE = os.environ.get("NEXT_PUBLIC_BASE_PATH", "").strip("/")
REQUERIR_NAVEGADOR = os.environ.get("SIHCA_REQUIRE_BROWSER") == "1" or os.environ.get("CI") == "true"


def encontrar_chrome():
    candidatos = [
        os.environ.get("SIHCA_CHROME"),
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    ]
    for nombre in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome"):
        candidatos.append(shutil.which(nombre))
    for c in candidatos:
        if c and Path(c).is_file():
            return c
    return None


CHROME = encontrar_chrome()


class ServidorEstatico:
    def __init__(self, directorio: Path, prefijo: str | None = None):
        base = PREFIJO_BASE if prefijo is None else prefijo.strip("/")
        prefijo_url = f"/{base}" if base else ""

        class Handler(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *_args):
                pass

            def translate_path(self, path):
                limpio = path.split("?", 1)[0].split("#", 1)[0]
                if prefijo_url:
                    if limpio == prefijo_url:
                        limpio = prefijo_url + "/"
                    if not limpio.startswith(prefijo_url + "/"):
                        return str(Path(directorio) / ".__fuera_de_base__")
                    limpio = limpio[len(prefijo_url):]
                return super().translate_path(limpio)

        handler = functools.partial(Handler, directory=str(directorio))
        self.server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        self.puerto = self.server.server_address[1]
        self.prefijo = prefijo_url
        self.hilo = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.hilo.start()

    @property
    def url(self):
        return f"http://127.0.0.1:{self.puerto}{self.prefijo}/"

    def cerrar(self):
        self.server.shutdown()
        self.server.server_close()


class SesionNavegador:
    def __init__(
        self,
        url: str,
        extra_args: tuple[str, ...] = (),
        blocked_urls: tuple[str, ...] = ("*tile.openstreetmap.org/*",),
    ):
        self.perfil = tempfile.TemporaryDirectory(prefix="sihca-chrome-", ignore_cleanup_errors=True)
        self.archivo_puerto = Path(self.perfil.name) / "DevToolsActivePort"
        self.stderr_path = Path(self.perfil.name) / "chrome-stderr.log"
        self.puerto = None
        with open(self.stderr_path, "wb") as errfile:
            self.proc = subprocess.Popen(
                [
                    CHROME,
                    "--headless=new",
                    "--no-sandbox",
                    "--disable-dev-shm-usage",
                    "--enable-unsafe-swiftshader",
                    "--disable-extensions",
                    "--no-first-run",
                    "--no-default-browser-check",
                    "--hide-scrollbars",
                    "--remote-debugging-address=127.0.0.1",
                    "--remote-debugging-port=0",
                    "--remote-allow-origins=*",
                    f"--user-data-dir={self.perfil.name}",
                    "--window-size=1440,900",
                    *extra_args,
                    "about:blank",
                ],
                stdout=subprocess.DEVNULL,
                stderr=errfile,
            )
        self.ws = None
        self.msg_id = 0
        self.events = []
        limite = time.monotonic() + 30.0
        while time.monotonic() < limite:
            restante = max(0.1, min(0.5, limite - time.monotonic()))
            try:
                if self.archivo_puerto.is_file():
                    self.puerto = int(
                        self.archivo_puerto.read_text(encoding="utf-8").splitlines()[0]
                    )
                    with urllib.request.urlopen(f"http://127.0.0.1:{self.puerto}/json", timeout=restante) as r:
                        paginas = [t for t in json.load(r) if t.get("type") == "page"]
                    if paginas:
                        self.ws = websocket.create_connection(paginas[0]["webSocketDebuggerUrl"], timeout=10)
                        break
            except Exception:
                pass
            time.sleep(min(0.2, max(0.0, limite - time.monotonic())))
        if self.ws is None:
            detalle = ""
            try:
                detalle = self.stderr_path.read_text(encoding="utf-8", errors="replace")[-1500:].strip()
            except Exception:
                pass
            self.cerrar()
            mensaje = "No se pudo iniciar Chrome headless con CDP"
            if detalle:
                mensaje += f"\n--- stderr de Chrome ---\n{detalle}"
            if os.environ.get("SIHCA_ALLOW_BROWSER_SKIP") == "1" and not REQUERIR_NAVEGADOR:
                raise unittest.SkipTest(mensaje)
            raise AssertionError(mensaje)
        self.send("Page.enable")
        self.send("Runtime.enable")
        self.send("Log.enable")
        self.send("Network.enable")
        # Bloquear URLs antes de navegar evita carreras con la carga inicial.
        self.send("Network.setBlockedURLs", {"urls": list(blocked_urls)})
        self.send("Page.navigate", {"url": url})

    def send(self, method, params=None):
        self.msg_id += 1
        self.ws.send(json.dumps({"id": self.msg_id, "method": method, "params": params or {}}))
        while True:
            msg = json.loads(self.ws.recv())
            if msg.get("id") == self.msg_id:
                return msg.get("result", {})
            if "method" in msg:
                self.events.append(msg)

    def pump(self, seconds):
        fin = time.time() + seconds
        while time.time() < fin:
            self.ws.settimeout(0.05)
            try:
                msg = json.loads(self.ws.recv())
                if "method" in msg:
                    self.events.append(msg)
            except Exception:
                pass
        self.ws.settimeout(10)

    def eval(self, expr, await_promise=False):
        params = {"expression": expr, "returnByValue": True}
        if await_promise:
            params["awaitPromise"] = True
        r = self.send("Runtime.evaluate", params)
        if "exceptionDetails" in r:
            raise AssertionError(f"Error JS: {r['exceptionDetails'].get('text')}")
        return r.get("result", {}).get("value")

    def esperar(self, expr, timeout=8):
        fin = time.time() + timeout
        ultimo = None
        while time.time() < fin:
            ultimo = self.eval(expr)
            if ultimo:
                return ultimo
            self.pump(0.15)
        raise AssertionError(f"Timeout esperando: {expr} (último={ultimo!r})")

    def cambiar_valor(self, selector, valor):
        self.eval(
            f"""(() => {{
              const el = document.querySelector({json.dumps(selector)});
              const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
              setter.call(el, {json.dumps(str(valor))});
              el.dispatchEvent(new Event('input', {{bubbles: true}}));
              el.dispatchEvent(new Event('change', {{bubbles: true}}));
            }})()"""
        )

    def seleccionar(self, selector, valor):
        self.eval(
            f"""(() => {{
              const el = document.querySelector({json.dumps(selector)});
              const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
              setter.call(el, {json.dumps(str(valor))});
              el.dispatchEvent(new Event('change', {{bubbles: true}}));
            }})()"""
        )

    def click_en(self, x, y):
        for tipo in ("mouseMoved", "mousePressed", "mouseReleased"):
            parametros = {"type": tipo, "x": x, "y": y, "button": "left", "clickCount": 1}
            if tipo == "mouseMoved":
                parametros.pop("button")
                parametros.pop("clickCount")
            self.send("Input.dispatchMouseEvent", parametros)

    def pulsar_tecla(self, key):
        virtuales = {"Escape": 27, "Enter": 13, "ArrowDown": 40, "ArrowUp": 38}
        for tipo in ("keyDown", "keyUp"):
            self.send(
                "Input.dispatchKeyEvent",
                {
                    "type": tipo,
                    "key": key,
                    "code": key,
                    "windowsVirtualKeyCode": virtuales.get(key, 0),
                    "nativeVirtualKeyCode": virtuales.get(key, 0),
                },
            )

    def errores_js(self):
        salida = []
        for ev in self.events:
            if ev.get("method") == "Runtime.exceptionThrown":
                det = ev["params"]["exceptionDetails"]
                salida.append(det.get("exception", {}).get("description") or det.get("text"))
            elif ev.get("method") == "Runtime.consoleAPICalled" and ev["params"].get("type") == "error":
                salida.append("console.error: " + str([a.get("value") for a in ev["params"].get("args", [])]))
            elif ev.get("method") == "Log.entryAdded":
                entry = ev["params"].get("entry", {})
                if entry.get("level") != "error":
                    continue
                texto = str(entry.get("text", ""))
                url = str(entry.get("url", ""))
                if "tile.openstreetmap.org" in texto or "tile.openstreetmap.org" in url:
                    continue
                if "hillshade" in url and "ERR_BLOCKED_BY_CLIENT" in texto:
                    continue
                salida.append("log.error: " + texto)
        return salida

    def cerrar(self):
        try:
            if self.ws:
                self.ws.close()
        except Exception:
            pass
        try:
            self.proc.terminate()
            self.proc.wait(timeout=5)
        except Exception:
            try:
                self.proc.kill()
                self.proc.wait(timeout=5)
            except Exception:
                pass
        try:
            self.perfil.cleanup()
        except Exception:
            pass


def requiere_navegador(clase):
    if HAY_WEBSOCKET and CHROME:
        return clase
    mensaje = "requiere Chrome y websocket-client"
    if REQUERIR_NAVEGADOR:
        raise AssertionError(mensaje)
    return unittest.skip(mensaje)(clase)


@requiere_navegador
class TestNavegador(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not (SITE / "index.html").is_file():
            mensaje = "falta web/out; ejecuta `npm run build` en web/"
            if REQUERIR_NAVEGADOR:
                raise AssertionError(mensaje)
            raise unittest.SkipTest(mensaje)

    def setUp(self):
        self.servidor = ServidorEstatico(SITE)
        try:
            self.sesion = SesionNavegador(self.servidor.url)
        except Exception:
            self.servidor.cerrar()
            raise

    def tearDown(self):
        try:
            self.sesion.cerrar()
        except Exception:
            pass
        self.servidor.cerrar()

    def test_flujo_principal(self):
        s = self.sesion
        s.esperar("document.getElementById('titulo-corte')?.textContent === 'Villa de la Asunción'", timeout=12)
        s.esperar("document.querySelectorAll('canvas.maplibregl-canvas').length === 1")
        self.assertTrue(
            s.eval(
                "!!document.querySelector('.atmosfera') "
                "&& getComputedStyle(document.querySelector('.atmosfera')).pointerEvents === 'none' "
                "&& getComputedStyle(document.querySelector('.atmosfera')).backgroundImage.includes('gradient')"
            )
        )
        s.esperar("Number(document.getElementById('mapa').dataset.edificios) > 0")
        edificiosInicial = int(s.eval("document.getElementById('mapa').dataset.edificios"))
        self.assertEqual(s.eval("document.getElementById('anio').textContent"), "1575")
        self.assertTrue(s.eval("document.getElementById('chk-relieve').checked"))
        self.assertFalse(s.eval("document.getElementById('chk-mapa-base').checked"))
        self.assertEqual(s.eval("document.getElementById('mapa').dataset.pitch"), "0.0")
        self.assertEqual(s.eval("document.getElementById('btn-3d').textContent"), "3D")

        # Cambiar a 1993
        s.cambiar_valor("#slider", 8)
        s.esperar("document.getElementById('anio').textContent === '1993'", timeout=10)
        self.assertEqual(s.eval("document.getElementById('titulo-corte').textContent"), "Ciudad de Aguascalientes")
        self.assertEqual(s.eval("document.getElementById('resumen-manzanas').textContent"), "4,933")
        self.assertFalse(s.eval("document.getElementById('estado').classList.contains('visible')"))
        s.esperar(
            f"Number(document.getElementById('mapa').dataset.edificios) > {edificiosInicial}",
            timeout=10,
        )
        mapaRect = s.eval(
            "(() => { const r = document.getElementById('mapa').getBoundingClientRect(); "
            "return [r.left, r.top, r.width, r.height]; })()"
        )
        encontrado = False
        puntoEdificio = None
        for fx, fy in ((0.5, 0.5), (0.45, 0.45), (0.55, 0.55), (0.4, 0.55), (0.6, 0.45)):
            x = mapaRect[0] + mapaRect[2] * fx
            y = mapaRect[1] + mapaRect[3] * fy
            s.click_en(x, y)
            s.pump(0.15)
            if s.eval("!!document.getElementById('ficha-edificio')"):
                encontrado = True
                puntoEdificio = (x, y)
                break
        self.assertTrue(encontrado, "el click sobre un edificio debe abrir su ficha")
        fichaTexto = s.eval("document.getElementById('ficha-edificio').textContent")
        self.assertIn("Edificio simulado", fichaTexto)
        self.assertIn("Altura visual", fichaTexto)
        self.assertIn("Datos ilustrativos", fichaTexto)
        s.pulsar_tecla("Escape")
        s.esperar("!document.getElementById('ficha-edificio')")
        s.click_en(*puntoEdificio)
        s.esperar("!!document.getElementById('ficha-edificio')")
        s.click_en(mapaRect[0] + 4, mapaRect[1] + mapaRect[3] * 0.75)
        s.esperar("!document.getElementById('ficha-edificio')")

        # Panel de capas: se despliega desde el icono del mapa; solo Manzana activa por defecto
        self.assertTrue(
            s.eval(
                "!!document.getElementById('btn-capas') "
                "&& document.getElementById('panel-capas').hidden === true "
                "&& document.getElementById('btn-capas').getAttribute('aria-expanded') === 'false'"
            )
        )
        s.eval("document.getElementById('btn-capas').click()")
        s.esperar("document.getElementById('panel-capas').hidden === false")
        self.assertEqual(s.eval("document.getElementById('btn-capas').getAttribute('aria-expanded')"), "true")
        self.assertEqual(s.eval("document.getElementById('capas-total').textContent"), "55 capas")
        self.assertEqual(s.eval("document.querySelectorAll('#capas input[type=checkbox]').length"), 55)
        self.assertTrue(s.eval("document.getElementById('capa-012').checked"))
        self.assertFalse(s.eval("document.getElementById('capa-100').checked"))
        s.eval("document.getElementById('capa-012').click()")
        s.esperar("document.getElementById('mapa').dataset.edificios === '0'")
        s.eval("document.getElementById('capa-012').click()")
        s.esperar("Number(document.getElementById('mapa').dataset.edificios) > 0")
        s.eval("document.getElementById('capa-100').click()")
        s.esperar(
            "document.getElementById('capa-100').checked "
            "&& document.getElementById('mapa').dataset.rellenos === '1' "
            "&& document.getElementById('mapa').dataset.lineas === '1'"
        )
        s.eval("document.getElementById('capa-100').click()")
        s.esperar(
            "!document.getElementById('capa-100').checked "
            "&& document.getElementById('mapa').dataset.rellenos === '0'"
        )
        s.eval("document.getElementById('capa-503').click()")
        s.esperar("document.querySelectorAll('#etiquetas-mapa .etiqueta-mapa').length === 1")
        s.esperar(
            "[...document.querySelectorAll('#etiquetas-mapa .etiqueta-mapa')]"
            ".some(e => e.style.display !== 'none' && e.style.visibility !== 'hidden' "
            "&& e.textContent.includes('BARRIO DEL ENCINO'))"
        )
        s.eval("document.getElementById('capa-503').click()")
        s.esperar("document.querySelectorAll('#etiquetas-mapa .etiqueta-mapa').length === 0")
        s.pulsar_tecla("Escape")
        s.esperar("document.getElementById('panel-capas').hidden === true")
        self.assertEqual(s.eval("document.activeElement.id"), "btn-capas")

        # Botón 3D inclina y regresa a cenital
        s.eval("document.getElementById('btn-3d').click()")
        s.esperar("parseFloat(document.getElementById('mapa').dataset.pitch) > 45", timeout=6)
        self.assertEqual(s.eval("document.getElementById('btn-3d').textContent"), "2D")
        s.eval("document.getElementById('btn-3d').click()")
        s.esperar("document.getElementById('mapa').dataset.pitch === '0.0'", timeout=6)
        self.assertEqual(s.eval("document.getElementById('btn-3d').textContent"), "3D")

        # Exageración 3D: 0–0.5×, inicia en 0.10×
        self.assertEqual(s.eval("document.getElementById('valor-exageracion').textContent"), "0.10×")
        self.assertEqual(s.eval("document.getElementById('slider-exageracion').min"), "0")
        self.assertEqual(s.eval("document.getElementById('slider-exageracion').max"), "0.5")
        s.cambiar_valor("#slider-exageracion", "0.5")
        s.esperar("document.getElementById('valor-exageracion').textContent === '0.50×'")
        s.cambiar_valor("#slider-exageracion", "0")
        s.esperar("document.getElementById('valor-exageracion').textContent === '0.00×'")
        s.cambiar_valor("#slider-exageracion", "0.1")
        s.esperar("document.getElementById('valor-exageracion').textContent === '0.10×'")

        # Exageración del relieve: 5 niveles discretos, textura y terreno 3D activos
        s.esperar(
            "document.getElementById('mapa').dataset.terreno === 'visible' "
            "&& document.getElementById('mapa').dataset.relieveUrl.endsWith('data/AGUASCA/hillshade.webp')"
        )
        self.assertEqual(s.eval("document.getElementById('valor-relieve').textContent"), "1×")
        self.assertEqual(s.eval("document.getElementById('slider-relieve').max"), "2")
        s.cambiar_valor("#slider-relieve", "2")
        s.esperar("document.getElementById('valor-relieve').textContent === '2×'")
        s.esperar(
            "document.getElementById('mapa').dataset.relieve === '2' "
            "&& document.getElementById('mapa').dataset.relieveUrl.endsWith('data/AGUASCA/hillshade-2.webp') "
            "&& document.getElementById('mapa').dataset.terreno === 'visible'"
        )
        s.cambiar_valor("#slider-relieve", "0")
        s.esperar("document.getElementById('valor-relieve').textContent === '0×'")
        s.esperar(
            "document.getElementById('mapa').dataset.relieve === '0' "
            "&& document.getElementById('mapa').dataset.relieveUrl === '' "
            "&& document.getElementById('mapa').dataset.terreno === 'oculto'"
        )
        s.cambiar_valor("#slider-relieve", "1")
        s.esperar("document.getElementById('valor-relieve').textContent === '1×'")
        s.esperar(
            "document.getElementById('mapa').dataset.terreno === 'visible' "
            "&& document.getElementById('mapa').dataset.relieveUrl.endsWith('data/AGUASCA/hillshade.webp')"
        )

        # Mapa base bloqueado -> debe caer al relieve local con aviso visible
        s.eval("document.getElementById('chk-mapa-base').click()")
        s.esperar(
            "!document.getElementById('chk-mapa-base').checked && document.getElementById('chk-relieve').checked",
            timeout=10,
        )
        self.assertTrue(s.eval("document.getElementById('estado').classList.contains('visible')"))
        self.assertIn("mapa base", s.eval("document.getElementById('estado').textContent").lower())
        s.esperar(
            "document.getElementById('mapa').dataset.terreno === 'visible' "
            "&& !document.getElementById('slider-relieve').disabled"
        )

        # Reproducción: avanza un corte y pausa
        s.cambiar_valor("#slider", 0)
        s.esperar("document.getElementById('anio').textContent === '1575'", timeout=8)
        s.eval("document.getElementById('btn-play').click()")
        s.esperar("document.getElementById('anio').textContent !== '1575'", timeout=8)
        self.assertIn("Pausar", s.eval("document.getElementById('btn-play').textContent"))
        s.eval("document.getElementById('btn-play').click()")
        self.assertIn("Reproducir", s.eval("document.getElementById('btn-play').textContent"))

        # El pie con atribuciones y aviso de simulación sigue visible en móvil.
        s.send(
            "Emulation.setDeviceMetricsOverride",
            {"width": 390, "height": 844, "deviceScaleFactor": 1, "mobile": True},
        )
        s.pump(0.2)
        self.assertTrue(
            s.eval(
                "getComputedStyle(document.querySelector('.pie')).display !== 'none' "
                "&& document.querySelector('.pie').getBoundingClientRect().height > 0"
            )
        )
        self.assertIn(
            "simulación ilustrativa",
            s.eval("document.querySelector('.pie').textContent").lower(),
        )
        s.send("Emulation.clearDeviceMetricsOverride")

        self.assertEqual(s.errores_js(), [])

    def test_capas_icono_en_mapa(self):
        s = self.sesion
        s.esperar("document.getElementById('anio')?.textContent === '1575'", timeout=12)
        s.esperar("Number(document.getElementById('mapa').dataset.edificios) > 0")
        self.assertTrue(
            s.eval(
                "!!document.getElementById('btn-capas') "
                "&& document.getElementById('panel-capas').hidden === true"
            )
        )
        geometria = s.eval(
            """(() => {
              const b = document.getElementById('btn-capas').getBoundingClientRect();
              const n = document.querySelector('.maplibregl-ctrl-top-right .maplibregl-ctrl')?.getBoundingClientRect();
              return {boton: [b.left, b.top, b.right, b.bottom], nav: n ? [n.left, n.top, n.right, n.bottom] : null};
            })()"""
        )
        boton, nav = geometria["boton"], geometria["nav"]
        self.assertGreaterEqual(boton[2] - boton[0], 44)
        self.assertGreaterEqual(boton[3] - boton[1], 44)
        if nav:
            self.assertTrue(
                boton[2] <= nav[0] or boton[0] >= nav[2] or boton[3] <= nav[1] or boton[1] >= nav[3],
                f"el icono de capas {boton} se solapa con la navegación {nav}",
            )

        s.eval("document.getElementById('btn-capas').click()")
        s.esperar("document.getElementById('panel-capas').hidden === false")
        s.eval("document.getElementById('capa-100').click()")
        s.esperar(
            "document.getElementById('capa-100').checked "
            "&& document.getElementById('mapa').dataset.rellenos === '1'"
        )
        s.eval("document.getElementById('btn-cerrar-capas').click()")
        s.esperar("document.getElementById('panel-capas').hidden === true")
        self.assertEqual(s.eval("document.activeElement.id"), "btn-capas")

        # El estado de capas persiste al reabrir
        s.eval("document.getElementById('btn-capas').click()")
        s.esperar("document.getElementById('panel-capas').hidden === false")
        self.assertTrue(s.eval("document.getElementById('capa-100').checked"))

        # Clic fuera cierra el panel
        punto = s.eval(
            "(() => { const r = document.getElementById('titulo-corte').getBoundingClientRect(); "
            "return [r.left + r.width / 2, r.top + r.height / 2]; })()"
        )
        s.click_en(*punto)
        s.esperar("document.getElementById('panel-capas').hidden === true")

        # Escape cierra y devuelve foco al icono
        s.eval("document.getElementById('btn-capas').click()")
        s.esperar("document.getElementById('panel-capas').hidden === false")
        s.pulsar_tecla("Escape")
        s.esperar("document.getElementById('panel-capas').hidden === true")
        self.assertEqual(s.eval("document.activeElement.id"), "btn-capas")

        s.eval("document.getElementById('btn-capas').click()")
        s.eval("document.getElementById('capa-100').click()")
        s.esperar(
            "!document.getElementById('capa-100').checked "
            "&& document.getElementById('mapa').dataset.rellenos === '0'"
        )

        # En 1993 el panel tiene scroll y en móvil no tapa navegación ni sale del mapa
        s.cambiar_valor("#slider", 8)
        s.esperar("document.getElementById('anio').textContent === '1993'", timeout=12)
        s.esperar("Number(document.getElementById('mapa').dataset.edificios) > 0", timeout=12)
        s.esperar("document.querySelectorAll('#capas input[type=checkbox]').length === 55")
        s.send(
            "Emulation.setDeviceMetricsOverride",
            {"width": 390, "height": 844, "deviceScaleFactor": 1, "mobile": True},
        )
        s.pump(0.4)
        geometria = s.eval(
            """(() => {
              const b = document.getElementById('btn-capas').getBoundingClientRect();
              const p = document.getElementById('panel-capas').getBoundingClientRect();
              const m = document.getElementById('mapa').getBoundingClientRect();
              const n = document.querySelector('.maplibregl-ctrl-top-right .maplibregl-ctrl')?.getBoundingClientRect();
              const panel = document.getElementById('panel-capas');
              return {
                boton: [b.left, b.top, b.right, b.bottom],
                panel: [p.left, p.top, p.right, p.bottom],
                mapa: [m.left, m.top, m.right, m.bottom],
                nav: n ? [n.left, n.top, n.right, n.bottom] : null,
                vw: innerWidth,
                vh: innerHeight,
                scroll: panel.scrollHeight > panel.clientHeight,
              };
            })()"""
        )
        boton, panel, mapa, nav = (
            geometria["boton"],
            geometria["panel"],
            geometria["mapa"],
            geometria["nav"],
        )
        vw, vh = geometria["vw"], geometria["vh"]
        self.assertTrue(geometria["scroll"], "el panel de 55 capas debe tener scroll en móvil")
        for rect in (boton, panel):
            self.assertGreaterEqual(rect[0], -0.5)
            self.assertGreaterEqual(rect[1], -0.5)
            self.assertLessEqual(rect[2], vw + 0.5)
            self.assertLessEqual(rect[3], vh + 0.5)
        self.assertGreaterEqual(panel[0], mapa[0] - 0.5)
        self.assertLessEqual(panel[2], mapa[2] + 0.5)
        self.assertLessEqual(panel[3], mapa[3] + 0.5)
        if nav:
            self.assertTrue(
                panel[2] <= nav[0] or panel[0] >= nav[2] or panel[3] <= nav[1] or panel[1] >= nav[3],
                f"el panel de capas {panel} tapa la navegación {nav}",
            )
        s.send("Emulation.clearDeviceMetricsOverride")
        s.pump(0.3)

        # Abrir capas con ficha visible cierra la ficha para no solaparse
        s.eval("document.getElementById('btn-capas').click()")
        s.esperar("document.getElementById('panel-capas').hidden === true")
        mapaRect = s.eval(
            "(() => { const r = document.getElementById('mapa').getBoundingClientRect(); "
            "return [r.left, r.top, r.width, r.height]; })()"
        )
        abierta = False
        for fx, fy in ((0.5, 0.5), (0.45, 0.45), (0.55, 0.55), (0.4, 0.55), (0.6, 0.45)):
            s.click_en(mapaRect[0] + mapaRect[2] * fx, mapaRect[1] + mapaRect[3] * fy)
            s.pump(0.15)
            if s.eval("!!document.getElementById('ficha-edificio')"):
                abierta = True
                break
        self.assertTrue(abierta, "debe abrirse la ficha de edificio")
        s.eval("document.getElementById('btn-capas').click()")
        s.esperar("document.getElementById('panel-capas').hidden === false")
        self.assertFalse(s.eval("!!document.getElementById('ficha-edificio')"))
        self.assertEqual(s.errores_js(), [])

    def test_busqueda_historica_ficha_movil_y_fuentes(self):
        s = self.sesion
        s.esperar("document.getElementById('titulo-corte')?.textContent === 'Villa de la Asunción'", timeout=12)

        manifiesto = s.eval(
            """(async () => {
              const link = document.querySelector('link[rel="manifest"]');
              if (!link) return null;
              const r = await fetch(link.href);
              const j = await r.json();
              const icono = await fetch(new URL(j.icons[0].src, link.href));
              return {
                href: link.href,
                status: r.status,
                name: j.name,
                display: j.display,
                start: new URL(j.start_url, link.href).href,
                iconos: j.icons.length,
                iconStatus: icono.status,
                iconType: icono.headers.get("content-type"),
              };
            })()""",
            await_promise=True,
        )
        self.assertIsNotNone(manifiesto, "falta <link rel=manifest>")
        self.assertEqual(manifiesto["status"], 200)
        self.assertIn("manifest.webmanifest", manifiesto["href"])
        self.assertIn("SIHCA", manifiesto["name"])
        self.assertEqual(manifiesto["display"], "standalone")
        self.assertEqual(manifiesto["start"], self.servidor.url)
        self.assertGreaterEqual(manifiesto["iconos"], 3)
        self.assertEqual(manifiesto["iconStatus"], 200)
        self.assertIn("image/png", manifiesto["iconType"])

        s.eval("document.getElementById('btn-fuentes').click()")
        s.esperar("document.querySelector('.dialogo-fuentes')?.open === true")
        textoFuentes = s.eval("document.querySelector('.dialogo-fuentes').textContent")
        self.assertIn("Copernicus", textoFuentes)
        self.assertIn("Tiltshift", textoFuentes)
        self.assertIn("simulación", textoFuentes.lower())
        s.pulsar_tecla("Escape")
        s.esperar("document.querySelector('.dialogo-fuentes')?.open === false")

        s.cambiar_valor("#buscador-historico", "zzzzzz")
        s.esperar("document.querySelector('.buscador-vacio')?.textContent.includes('Sin resultados')")
        s.cambiar_valor("#buscador-historico", "barrio del encino")
        s.esperar("document.querySelectorAll('.buscador-resultado').length > 0")
        resultados = s.eval(
            "[...document.querySelectorAll('.buscador-resultado')].map(e => e.textContent)"
        )
        self.assertTrue(any("BARRIO DEL ENCINO" in r and "1993" in r for r in resultados))
        s.eval("document.getElementById('buscador-historico').focus()")
        s.pulsar_tecla("Escape")
        s.esperar("!document.querySelector('.buscador-resultados')")
        s.pulsar_tecla("ArrowDown")
        s.esperar("!!document.querySelector('.buscador-resultado.activo')")
        self.assertTrue(
            s.eval(
                "document.querySelector('.buscador-resultado') === "
                "document.querySelector('.buscador-resultado.activo')"
            ),
            "ArrowDown al reabrir debe marcar el primer resultado",
        )
        s.eval(
            "[...document.querySelectorAll('.buscador-resultado')]"
            ".find(e => e.textContent.includes('1993')).click()"
        )
        s.esperar("document.getElementById('anio').textContent === '1993'", timeout=12)
        self.assertEqual(s.eval("document.getElementById('buscador-historico').value"), "")
        s.esperar("document.getElementById('capa-503').checked")
        s.esperar(
            "document.getElementById('mapa').dataset.enfoque?.startsWith('-102.29')",
            timeout=8,
        )
        s.esperar(
            "[...document.querySelectorAll('#etiquetas-mapa .etiqueta-mapa')]"
            ".some(e => e.textContent.includes('BARRIO DEL ENCINO') "
            "&& e.style.display !== 'none' && e.style.visibility !== 'hidden')",
            timeout=8,
        )
        s.esperar("Number(document.getElementById('mapa').dataset.edificios) > 0", timeout=10)

        mapaRect = s.eval(
            "(() => { const r = document.getElementById('mapa').getBoundingClientRect(); "
            "return [r.left, r.top, r.width, r.height]; })()"
        )
        abierta = False
        for fx, fy in ((0.5, 0.5), (0.48, 0.52), (0.52, 0.48), (0.45, 0.55), (0.55, 0.45)):
            s.click_en(mapaRect[0] + mapaRect[2] * fx, mapaRect[1] + mapaRect[3] * fy)
            s.pump(0.15)
            if s.eval("!!document.getElementById('ficha-edificio')"):
                abierta = True
                break
        self.assertTrue(abierta, "el clic en un edificio debe abrir la ficha flotante")
        fichaTexto = s.eval("document.getElementById('ficha-edificio').textContent")
        self.assertIn("Edificio simulado", fichaTexto)
        self.assertIn("Aguascalientes · 1993", fichaTexto)
        self.assertIn("Altura visual", fichaTexto)
        self.assertIn("Datos ilustrativos", fichaTexto)

        s.send(
            "Emulation.setDeviceMetricsOverride",
            {"width": 390, "height": 844, "deviceScaleFactor": 1, "mobile": True},
        )
        s.pump(0.4)
        geometria = s.eval(
            """(() => {
              const f = document.getElementById('ficha-edificio').getBoundingClientRect();
              const n = document.querySelector('.maplibregl-ctrl-top-right')?.getBoundingClientRect();
              return {
                ficha: [f.left, f.top, f.right, f.bottom],
                nav: n ? [n.left, n.top, n.right, n.bottom] : null,
                vw: innerWidth,
                vh: innerHeight,
              };
            })()"""
        )
        ficha, nav, vw, vh = geometria["ficha"], geometria["nav"], geometria["vw"], geometria["vh"]
        self.assertGreaterEqual(ficha[0], 0)
        self.assertGreaterEqual(ficha[1], 0)
        self.assertLessEqual(ficha[2], vw + 0.5)
        self.assertLessEqual(ficha[3], vh + 0.5)
        if nav:
            self.assertTrue(
                ficha[2] <= nav[0]
                or ficha[3] <= nav[1]
                or ficha[0] >= nav[2]
                or ficha[1] >= nav[3],
                f"la ficha {ficha} tapa los controles {nav}",
            )
        s.send("Emulation.clearDeviceMetricsOverride")
        s.pump(0.3)
        s.pulsar_tecla("Escape")
        s.esperar("!document.getElementById('ficha-edificio')")

        s.cambiar_valor("#buscador-historico", "plaza")
        s.esperar("document.querySelectorAll('.buscador-resultado').length > 0")
        s.seleccionar("#selector-ciudad", "MEXICALI")
        s.esperar("document.getElementById('anio').textContent === '1902'", timeout=15)
        s.esperar("document.getElementById('buscador-historico').value === ''")
        self.assertEqual(s.errores_js(), [])

    def test_calles_siguen_angulo_y_giran_con_mapa(self):
        def orientacion(angulo):
            a = ((angulo + 180) % 360 + 360) % 360 - 180
            if a > 90:
                a -= 180
            elif a <= -90:
                a += 180
            return a

        s = self.sesion
        s.esperar("document.getElementById('anio')?.textContent === '1575'", timeout=12)
        s.cambiar_valor("#slider", 8)
        s.esperar("document.getElementById('anio').textContent === '1993'", timeout=12)
        s.esperar("Number(document.getElementById('mapa').dataset.edificios) > 0", timeout=12)
        s.eval("document.getElementById('btn-capas').click()")
        s.esperar("document.getElementById('panel-capas').hidden === false")
        for layer in ("200", "101", "210"):
            s.eval(f"document.getElementById('capa-{layer}').click()")
            s.esperar(f"document.getElementById('capa-{layer}').checked")
        s.pulsar_tecla("Escape")
        s.esperar("document.getElementById('panel-capas').hidden === true")
        s.esperar("document.querySelectorAll('#etiquetas-mapa .etiqueta-mapa[data-layer=\"200\"]').length > 0")
        s.esperar("document.querySelectorAll('#etiquetas-mapa .etiqueta-mapa[data-layer=\"101\"]').length > 0")
        s.esperar("document.querySelectorAll('#etiquetas-mapa .etiqueta-mapa[data-layer=\"210\"]').length > 0")
        s.esperar("document.getElementById('mapa').dataset.bearing !== undefined")

        def estado_etiquetas():
            return s.eval(
                """(() => {
                  const els = [...document.querySelectorAll('#etiquetas-mapa .etiqueta-mapa')];
                  const angulo = (t) => {
                    const m = t.match(/rotate\\(([-0-9.]+)deg\\)/);
                    return m ? parseFloat(m[1]) : 0;
                  };
                  const calles = els.filter(e => e.dataset.layer === '200');
                  const rios = els.filter(e => e.dataset.layer === '101' || e.dataset.layer === '210');
                  return {
                    bearing: parseFloat(document.getElementById('mapa').dataset.bearing),
                    calles: calles.map(e => ({
                      base: parseFloat(e.dataset.rotacionBase),
                      angulo: angulo(e.style.transform),
                      transform: e.style.transform,
                    })),
                    callesConRotacion: calles.filter(e => e.style.transform.includes('rotate(')).length,
                    riosConRotacion: rios.filter(e => e.style.transform.includes('rotate(')).length,
                    riosTotal: rios.length,
                  };
                })()"""
            )

        antes = estado_etiquetas()
        self.assertGreater(len(antes["calles"]), 0)
        self.assertGreater(antes["callesConRotacion"], 0, "Calle debe conservar el ángulo de angulo")
        self.assertGreater(antes["riosTotal"], 0)
        self.assertEqual(antes["riosConRotacion"], 0, "hidrografía y ferrocarril deben ser horizontales")
        for calle in antes["calles"]:
            esperado = orientacion(calle["base"] - antes["bearing"])
            self.assertAlmostEqual(calle["angulo"], esperado, delta=0.06)
            self.assertLessEqual(abs(calle["angulo"]), 90.0001)

        # Girar el mapa con arrastre derecho: las calles cambian de ángulo con el mapa
        r = s.eval(
            "(() => { const r = document.getElementById('mapa').getBoundingClientRect(); "
            "return [r.left, r.top, r.width, r.height]; })()"
        )
        cx, cy = r[0] + r[2] / 2, r[1] + r[3] / 2
        s.send("Input.dispatchMouseEvent", {"type": "mousePressed", "x": cx, "y": cy, "button": "right", "clickCount": 1})
        for i in range(1, 11):
            s.send(
                "Input.dispatchMouseEvent",
                {"type": "mouseMoved", "x": cx + i * 18, "y": cy, "button": "right", "buttons": 2},
            )
            s.pump(0.02)
        s.send(
            "Input.dispatchMouseEvent",
            {"type": "mouseReleased", "x": cx + 180, "y": cy, "button": "right", "clickCount": 1},
        )
        s.pump(0.8)
        despues = estado_etiquetas()
        self.assertNotEqual(despues["bearing"], antes["bearing"])
        self.assertEqual(despues["riosConRotacion"], 0)
        self.assertNotEqual(
            [c["angulo"] for c in antes["calles"]],
            [c["angulo"] for c in despues["calles"]],
            "las etiquetas de Calle deben girar con el mapa",
        )
        for calle in despues["calles"]:
            esperado = orientacion(calle["base"] - despues["bearing"])
            self.assertAlmostEqual(calle["angulo"], esperado, delta=0.06)
            self.assertLessEqual(abs(calle["angulo"]), 90.0001, "el texto debe voltearse para seguir legible")
        self.assertEqual(s.errores_js(), [])

    def test_etiquetas_se_ocultan_tras_edificios_en_3d(self):
        s = self.sesion
        s.esperar("document.getElementById('anio')?.textContent === '1575'", timeout=12)
        s.cambiar_valor("#slider", 8)
        s.esperar("document.getElementById('anio').textContent === '1993'", timeout=12)
        s.esperar("Number(document.getElementById('mapa').dataset.edificios) > 0", timeout=12)
        s.eval("document.getElementById('btn-capas').click()")
        s.esperar("document.getElementById('panel-capas').hidden === false")
        s.eval("document.getElementById('capa-200').click()")
        s.esperar("document.getElementById('capa-200').checked")
        s.pulsar_tecla("Escape")
        s.esperar("document.getElementById('panel-capas').hidden === true")
        s.esperar("document.querySelectorAll('#etiquetas-mapa .etiqueta-mapa[data-layer=\"200\"]').length > 0")
        r = s.eval(
            "(() => { const r = document.getElementById('mapa').getBoundingClientRect(); "
            "return [r.left, r.top, r.width, r.height]; })()"
        )
        cx, cy = r[0] + r[2] / 2, r[1] + r[3] / 2
        for _ in range(5):
            s.send("Input.dispatchMouseEvent", {"type": "mouseWheel", "x": cx, "y": cy, "deltaX": 0, "deltaY": -180})
            s.pump(0.12)
        s.pump(0.6)

        def estado():
            return s.eval(
                """(() => {
                  const els = [...document.querySelectorAll('#etiquetas-mapa .etiqueta-mapa[data-layer="200"]')];
                  const ocultas = els.filter(e => e.dataset.oculta === '1');
                  return {
                    total: els.length,
                    ocultas: ocultas.length,
                    ocultasDisplayNone: ocultas.filter(e => getComputedStyle(e).display === 'none').length,
                    visibles: els.filter(e => e.style.display !== 'none' && e.style.visibility !== 'hidden').length,
                  };
                })()"""
            )

        antes = estado()
        self.assertGreater(antes["visibles"], 0)
        self.assertEqual(antes["ocultas"], 0, "en 2D cenital no debe haber oclusión")

        s.eval("document.getElementById('btn-3d').click()")
        s.esperar("parseFloat(document.getElementById('mapa').dataset.pitch) > 45", timeout=20)
        s.esperar(
            "[...document.querySelectorAll('#etiquetas-mapa .etiqueta-mapa[data-layer=\"200\"]')]"
            ".some(e => e.dataset.oculta === '1')",
            timeout=20,
        )
        en3d = estado()
        self.assertGreater(en3d["ocultas"], 0, "en 3D debe haber etiquetas ocultas por edificios/terreno")
        self.assertEqual(en3d["ocultasDisplayNone"], en3d["ocultas"], "la etiqueta oculta debe ocultarse completa")
        self.assertGreater(en3d["visibles"], 0)

        s.eval("document.getElementById('btn-3d').click()")
        s.esperar("document.getElementById('mapa').dataset.pitch === '0.0'", timeout=20)
        s.esperar(
            "[...document.querySelectorAll('#etiquetas-mapa .etiqueta-mapa[data-layer=\"200\"]')]"
            ".every(e => e.dataset.oculta !== '1')",
            timeout=20,
        )
        self.assertGreater(estado()["visibles"], 0)
        self.assertEqual(s.errores_js(), [])

    def test_insignias_rasgos_y_equipamiento(self):
        s = self.sesion
        s.esperar("document.getElementById('anio')?.textContent === '1575'", timeout=12)
        s.cambiar_valor("#slider", 8)
        s.esperar("document.getElementById('anio').textContent === '1993'", timeout=12)
        s.esperar("Number(document.getElementById('mapa').dataset.edificios) > 0", timeout=12)
        s.eval("document.getElementById('btn-capas').click()")
        s.esperar("document.getElementById('panel-capas').hidden === false")
        for layer in ("503", "200"):
            s.eval(f"document.getElementById('capa-{layer}').click()")
            s.esperar(f"document.getElementById('capa-{layer}').checked")
        s.pulsar_tecla("Escape")
        s.esperar("document.getElementById('panel-capas').hidden === true")
        s.esperar("document.querySelectorAll('#etiquetas-mapa .etiqueta-insignia[data-layer=\"503\"]').length > 0")
        s.esperar("document.querySelectorAll('#etiquetas-mapa .etiqueta-mapa[data-layer=\"200\"]').length > 0")

        estilo = s.eval(
            """(() => {
              const el = document.querySelector('#etiquetas-mapa .etiqueta-insignia[data-layer="503"]');
              const cs = getComputedStyle(el);
              const antes = getComputedStyle(el, '::before');
              const despues = getComputedStyle(el, '::after');
              return {
                texto: el.textContent,
                tipo: el.dataset.tipo,
                color: cs.color,
                fondo: cs.backgroundColor,
                radio: cs.borderRadius,
                peso: cs.fontWeight,
                transform: el.style.transform,
                ancho: el.offsetWidth,
                alto: el.offsetHeight,
                tallo: antes.content,
                puntoRadio: despues.borderRadius,
                puntoFondo: despues.backgroundColor,
                callePlana: document.querySelectorAll('#etiquetas-mapa .etiqueta-mapa[data-layer="200"]:not(.etiqueta-insignia)').length,
              };
            })()"""
        )
        self.assertIn("BARRIO DEL ENCINO", estilo["texto"])
        self.assertEqual(estilo["tipo"], "insignia")
        self.assertEqual(estilo["color"], "rgb(255, 255, 255)")
        self.assertNotEqual(estilo["fondo"], "rgba(0, 0, 0, 0)")
        self.assertNotEqual(estilo["radio"], "0px")
        self.assertEqual(estilo["peso"], "700")
        self.assertNotIn("rotate(", estilo["transform"])
        self.assertGreater(estilo["ancho"], 0)
        self.assertGreater(estilo["alto"], 0)
        self.assertNotEqual(estilo["tallo"], "none")
        self.assertEqual(estilo["puntoRadio"], "50%")
        self.assertNotEqual(estilo["puntoFondo"], "rgba(0, 0, 0, 0)")
        self.assertGreater(estilo["callePlana"], 0, "las calles deben seguir como texto plano")

        # Al girar el mapa la insignia sigue horizontal
        r = s.eval(
            "(() => { const r = document.getElementById('mapa').getBoundingClientRect(); "
            "return [r.left, r.top, r.width, r.height]; })()"
        )
        cx, cy = r[0] + r[2] / 2, r[1] + r[3] / 2
        s.send("Input.dispatchMouseEvent", {"type": "mousePressed", "x": cx, "y": cy, "button": "right", "clickCount": 1})
        for i in range(1, 11):
            s.send(
                "Input.dispatchMouseEvent",
                {"type": "mouseMoved", "x": cx + i * 18, "y": cy, "button": "right", "buttons": 2},
            )
            s.pump(0.02)
        s.send(
            "Input.dispatchMouseEvent",
            {"type": "mouseReleased", "x": cx + 180, "y": cy, "button": "right", "clickCount": 1},
        )
        s.pump(0.6)
        self.assertNotIn(
            "rotate(",
            s.eval("document.querySelector('#etiquetas-mapa .etiqueta-insignia[data-layer=\"503\"]').style.transform"),
        )

        # Equipamiento desde otra tabla (textos) en Campeche 1993, capa 330
        s.seleccionar("#selector-ciudad", "CAMPECHE")
        s.esperar("document.getElementById('anio').textContent === '1658'", timeout=15)
        s.cambiar_valor("#slider", 6)
        s.esperar("document.getElementById('anio').textContent === '1993'", timeout=12)
        s.esperar("Number(document.getElementById('mapa').dataset.edificios) > 0", timeout=12)
        s.eval("document.getElementById('btn-capas').click()")
        s.esperar("document.getElementById('panel-capas').hidden === false")
        s.eval("document.getElementById('capa-330').click()")
        s.esperar("document.getElementById('capa-330').checked")
        s.pulsar_tecla("Escape")
        s.esperar("document.querySelectorAll('#etiquetas-mapa .etiqueta-insignia[data-layer=\"330\"]').length > 0")
        self.assertIn(
            "BALUARTE",
            s.eval("document.querySelector('#etiquetas-mapa .etiqueta-insignia[data-layer=\"330\"]').textContent"),
        )
        self.assertEqual(s.errores_js(), [])

    def test_cambio_de_ciudad_a_baja_california(self):
        s = self.sesion
        s.esperar("document.getElementById('titulo-corte')?.textContent === 'Villa de la Asunción'", timeout=12)
        self.assertEqual(
            s.eval("[...document.querySelectorAll('#selector-ciudad option')].map(o => o.value).join(',')"),
            "AGUASCA,MEXICALI,LAPAZ,CAMPECHE,SALTILLO,HERMOSIL,CDMX,GUADALA,MONTERRE",
        )
        self.assertEqual(
            s.eval("[...document.querySelectorAll('#selector-ciudad option')].map(o => o.textContent).join(',')"),
            "Aguascalientes,Mexicali,La Paz,Campeche,Saltillo,Hermosillo,Ciudad de México,Guadalajara,Monterrey",
        )
        s.seleccionar("#selector-ciudad", "MEXICALI")
        s.esperar("document.getElementById('anio').textContent === '1902'", timeout=15)
        self.assertEqual(s.eval("document.getElementById('titulo-corte').textContent"), "Pueblo de Mexicali")
        self.assertEqual(s.eval("document.getElementById('selector-ciudad').value"), "MEXICALI")
        self.assertEqual(s.eval("document.getElementById('resumen-manzanas').textContent"), "39")
        self.assertIn("Mexicali", s.eval("document.getElementById('mapa').getAttribute('aria-label')"))
        self.assertIn("Mexicali", s.eval("document.title"))
        self.assertEqual(s.eval("document.querySelectorAll('#capas input[type=checkbox]').length"), 7)
        s.esperar(
            "document.getElementById('mapa').dataset.terreno === 'visible' "
            "&& document.getElementById('mapa').dataset.relieveUrl.endsWith('data/MEXICALI/hillshade.webp') "
            "&& Number(document.getElementById('mapa').dataset.edificios) > 0",
            timeout=12,
        )
        s.seleccionar("#selector-ciudad", "AGUASCA")
        s.esperar("document.getElementById('anio').textContent === '1575'", timeout=15)
        self.assertEqual(s.eval("document.getElementById('titulo-corte').textContent"), "Villa de la Asunción")
        s.esperar(
            "document.getElementById('mapa').dataset.relieveUrl.endsWith('data/AGUASCA/hillshade.webp')",
            timeout=12,
        )
        self.assertEqual(s.errores_js(), [])

    def test_url_ciudad_sonora_y_copiar_enlace(self):
        s = SesionNavegador(self.servidor.url + "?ciudad=sonora")
        try:
            s.esperar("document.getElementById('selector-ciudad')?.value === 'HERMOSIL'", timeout=15)
            s.esperar("document.getElementById('anio')?.textContent === '1748'", timeout=12)
            self.assertEqual(
                s.eval("document.getElementById('titulo-corte').textContent"),
                "Real Precidio de San Pedro de la Conquista del Pitic",
            )
            self.assertEqual(s.eval("document.getElementById('resumen-manzanas').textContent"), "19")
            self.assertIn("Hermosillo", s.eval("document.getElementById('mapa').getAttribute('aria-label')"))
            self.assertIn("Hermosillo", s.eval("document.title"))
            s.esperar(
                "document.getElementById('mapa').dataset.terreno === 'visible' "
                "&& Number(document.getElementById('mapa').dataset.edificios) > 0",
                timeout=12,
            )
            s.esperar("new URL(location.href).searchParams.get('ciudad') === 'hermosillo'")
            self.assertEqual(
                s.eval("new URL(location.href).searchParams.get('ciudad')"),
                "hermosillo",
            )
            s.eval(
                "Object.defineProperty(navigator, 'clipboard', {"
                " value: { writeText: async (t) => { window.__linkCopiado = t; } },"
                " configurable: true })"
            )
            s.eval("document.getElementById('btn-copiar-enlace').click()")
            s.esperar("window.__linkCopiado?.includes('ciudad=hermosillo')")
            s.esperar("document.getElementById('btn-copiar-enlace').textContent.includes('Copiado')")
            self.assertEqual(
                s.eval("window.__linkCopiado"),
                self.servidor.url + "?ciudad=hermosillo&anio=1748&vista=2d&capas=012",
            )

            s.seleccionar("#selector-ciudad", "MEXICALI")
            s.esperar("document.getElementById('anio').textContent === '1902'", timeout=15)
            s.esperar("new URL(location.href).searchParams.get('ciudad') === 'mexicali'")
            self.assertEqual(
                s.eval("document.getElementById('btn-copiar-enlace').textContent"),
                "Copiar enlace",
            )
            self.assertEqual(s.errores_js(), [])
        finally:
            s.cerrar()

    def test_cdmx_url_y_cortes(self):
        s = SesionNavegador(self.servidor.url + "?ciudad=cdmx")
        try:
            s.esperar("document.getElementById('selector-ciudad')?.value === 'CDMX'", timeout=30)
            s.esperar("document.getElementById('anio')?.textContent === '1519'", timeout=20)
            self.assertEqual(
                s.eval("document.getElementById('titulo-corte').textContent"),
                "La Ciudad de México Tenochtitlan",
            )
            self.assertEqual(s.eval("document.getElementById('resumen-manzanas').textContent"), "5,713")
            self.assertIn("Ciudad de México", s.eval("document.getElementById('mapa').getAttribute('aria-label')"))
            self.assertIn("Ciudad de México", s.eval("document.title"))
            self.assertEqual(s.eval("document.getElementById('corte-indice').textContent"), "Corte 1 de 13")
            self.assertEqual(s.eval("document.getElementById('slider').max"), "12")
            self.assertEqual(s.eval("new URL(location.href).searchParams.get('ciudad')"), "cdmx")
            s.esperar(
                "document.getElementById('mapa').dataset.terreno === 'visible' "
                "&& document.getElementById('mapa').dataset.relieveUrl.endsWith('data/CDMX/hillshade.webp') "
                "&& Number(document.getElementById('mapa').dataset.edificios) > 0",
                timeout=25,
            )

            s.cambiar_valor("#slider", 8)
            s.esperar("document.getElementById('anio').textContent === '1880'", timeout=20)
            self.assertEqual(
                s.eval("document.getElementById('titulo-corte').textContent"),
                "La Ciudad de México",
            )
            self.assertEqual(s.eval("document.getElementById('resumen-manzanas').textContent"), "683")
            self.assertEqual(s.eval("document.getElementById('resumen-ha').textContent"), "· 550.9 ha")
            s.eval("document.getElementById('btn-capas').click()")
            s.esperar("document.getElementById('panel-capas').hidden === false")
            s.eval("document.getElementById('capa-100').click()")
            s.esperar("document.getElementById('mapa').dataset.aguaAnimada === '1'", timeout=10)
            s.pulsar_tecla("Escape")
            self.assertEqual(s.errores_js(), [])
        finally:
            s.cerrar()

    def test_guadalajara_y_monterrey_url_y_cortes(self):
        s = SesionNavegador(self.servidor.url + "?ciudad=guadalajara")
        try:
            s.esperar("document.getElementById('selector-ciudad')?.value === 'GUADALA'", timeout=20)
            s.esperar("document.getElementById('anio')?.textContent === '1595'", timeout=15)
            self.assertEqual(
                s.eval("document.getElementById('titulo-corte').textContent"),
                "Ciudad de Guadalajara",
            )
            self.assertEqual(s.eval("document.getElementById('resumen-manzanas').textContent"), "43")
            self.assertIn("Guadalajara", s.eval("document.getElementById('mapa').getAttribute('aria-label')"))
            self.assertIn("Guadalajara", s.eval("document.title"))
            self.assertEqual(s.eval("new URL(location.href).searchParams.get('ciudad')"), "guadalajara")
            s.esperar(
                "document.getElementById('mapa').dataset.terreno === 'visible' "
                "&& document.getElementById('mapa').dataset.relieveUrl.endsWith('data/GUADALA/hillshade.webp') "
                "&& Number(document.getElementById('mapa').dataset.edificios) > 0",
                timeout=20,
            )
            self.assertEqual(s.errores_js(), [])
        finally:
            s.cerrar()

        s = SesionNavegador(self.servidor.url + "?ciudad=monterrey")
        try:
            s.esperar("document.getElementById('selector-ciudad')?.value === 'MONTERRE'", timeout=20)
            s.esperar("document.getElementById('anio')?.textContent === '1765'", timeout=15)
            self.assertEqual(
                s.eval("document.getElementById('titulo-corte').textContent"),
                "Ciudad de Monterrey",
            )
            self.assertEqual(s.eval("document.getElementById('resumen-manzanas').textContent"), "190")
            self.assertIn("Monterrey", s.eval("document.getElementById('mapa').getAttribute('aria-label')"))
            self.assertIn("Monterrey", s.eval("document.title"))
            self.assertEqual(s.eval("new URL(location.href).searchParams.get('ciudad')"), "monterrey")
            s.esperar(
                "document.getElementById('mapa').dataset.terreno === 'visible' "
                "&& document.getElementById('mapa').dataset.relieveUrl.endsWith('data/MONTERRE/hillshade.webp') "
                "&& Number(document.getElementById('mapa').dataset.edificios) > 0",
                timeout=20,
            )
            s.cambiar_valor("#slider", 6)
            s.esperar("document.getElementById('anio').textContent === '1993'", timeout=20)
            self.assertEqual(
                s.eval("document.getElementById('titulo-corte').textContent"),
                "Ciudad de Monterrey",
            )
            s.eval("document.getElementById('btn-capas').click()")
            s.esperar("document.getElementById('panel-capas').hidden === false")
            s.eval("document.getElementById('capa-100').click()")
            s.esperar("document.getElementById('mapa').dataset.aguaAnimada === '1'", timeout=10)
            s.pulsar_tecla("Escape")
            self.assertEqual(s.errores_js(), [])
        finally:
            s.cerrar()

    def test_cambio_a_ciudades_nuevas(self):
        s = self.sesion
        s.esperar("document.getElementById('titulo-corte')?.textContent === 'Villa de la Asunción'", timeout=12)
        casos = [
            ("LAPAZ", "1886", "La Paz", "190"),
            ("CAMPECHE", "1658", "Villa de San Francisco de Campeche", "88"),
            ("SALTILLO", "1835", "La Villa de Saltillo", "104"),
        ]
        for localidad, anio, titulo, manzanas in casos:
            s.seleccionar("#selector-ciudad", localidad)
            s.esperar(
                f"document.getElementById('anio').textContent === {json.dumps(anio)}",
                timeout=15,
            )
            self.assertEqual(s.eval("document.getElementById('selector-ciudad').value"), localidad)
            self.assertEqual(s.eval("document.getElementById('titulo-corte').textContent"), titulo)
            self.assertEqual(s.eval("document.getElementById('resumen-manzanas').textContent"), manzanas)
            s.esperar(
                "document.getElementById('mapa').dataset.terreno === 'visible' "
                f"&& document.getElementById('mapa').dataset.relieveUrl.endsWith('data/{localidad}/hillshade.webp') "
                "&& Number(document.getElementById('mapa').dataset.edificios) > 0",
                timeout=12,
            )
        s.seleccionar("#selector-ciudad", "AGUASCA")
        s.esperar("document.getElementById('anio').textContent === '1575'", timeout=15)
        self.assertEqual(s.errores_js(), [])

    def test_nuevas_herramientas_tema_comparacion_tour_png_y_atajos(self):
        s = self.sesion
        s.esperar("document.getElementById('anio')?.textContent === '1575'", timeout=12)
        s.esperar("Number(document.getElementById('mapa').dataset.edificios) > 0")

        tema_inicial = s.eval("document.documentElement.dataset.theme")
        s.eval("document.getElementById('btn-tema').click()")
        s.esperar(
            f"document.documentElement.dataset.theme !== {json.dumps(tema_inicial)}"
        )
        tema_final = s.eval("document.documentElement.dataset.theme")
        self.assertEqual(
            s.eval("localStorage.getItem('sihca-tema')"),
            "oscuro" if tema_final == "dark" else "claro",
        )

        s.eval("document.getElementById('btn-comparar').click()")
        s.esperar("document.getElementById('panel-comparar') !== null")
        self.assertNotEqual(s.eval("document.getElementById('selector-comparacion').value"), "0")
        s.eval("document.getElementById('chk-huella-fantasma').click()")
        s.esperar("document.getElementById('chk-huella-fantasma').checked")

        s.eval("document.getElementById('btn-vista-dividida').click()")
        s.esperar("document.querySelector('.vista-dividida') !== null")
        self.assertTrue(s.eval("document.getElementById('btn-exportar-png').disabled"))

        s.eval("document.querySelector('.vista-divisor').focus()")
        s.pulsar_tecla("ArrowRight")
        s.pump(0.2)
        self.assertEqual(s.eval("document.getElementById('anio').textContent"), "1575")
        self.assertGreater(
            s.eval("parseFloat(document.querySelector('.vista-divisor').style.left)"), 50
        )

        s.eval("document.querySelector('.vista-cerrar').click()")
        s.esperar("!document.querySelector('.vista-dividida')")
        s.eval("document.getElementById('btn-comparar').click()")
        s.esperar("document.getElementById('panel-comparar') === null")

        s.eval("document.getElementById('btn-tour').click()")
        s.esperar("!!document.getElementById('tour-tarjeta')", timeout=8)
        s.esperar("parseFloat(document.getElementById('mapa').dataset.pitch) > 40", timeout=20)
        s.eval("document.getElementById('btn-tour').click()")
        s.esperar("!document.getElementById('tour-tarjeta')", timeout=8)

        s.eval(
            "window.__png=''; HTMLAnchorElement.prototype.click = function(){"
            " window.__png = this.download; };"
        )
        s.eval("document.getElementById('btn-exportar-png').click()")
        s.esperar("window.__png.length > 0", timeout=8)
        self.assertTrue(s.eval("window.__png").endswith(".png"))
        s.esperar("!document.getElementById('btn-exportar-png').disabled", timeout=8)

        s.eval(
            "(() => { const btn = document.getElementById('btn-3d'); btn.focus();"
            " btn.dispatchEvent(new KeyboardEvent('keydown', {key: ' ', bubbles: true, cancelable: true})); })()"
        )
        s.pump(0.2)
        self.assertEqual(
            s.eval("document.getElementById('btn-play').textContent"), "▶ Reproducir"
        )
        self.assertEqual(s.eval("document.getElementById('anio').textContent"), "1575")
        self.assertEqual(s.errores_js(), [])

    def test_insignias_visibles_al_mover_mapa(self):
        s = self.sesion
        s.esperar("document.getElementById('anio')?.textContent === '1575'", timeout=12)
        s.esperar("Number(document.getElementById('mapa').dataset.edificios) > 0")
        s.eval("document.getElementById('btn-capas').click()")
        s.esperar("document.getElementById('panel-capas').hidden === false")
        for layer in ("3A0", "35K"):
            s.eval(f"document.getElementById('capa-{layer}').click()")
            s.esperar(f"document.getElementById('capa-{layer}').checked")
        s.pulsar_tecla("Escape")
        s.esperar("document.getElementById('panel-capas').hidden === true")
        s.esperar("document.querySelectorAll('#etiquetas-mapa .etiqueta-insignia').length > 0")
        visible = (
            "[...document.querySelectorAll('#etiquetas-mapa .etiqueta-insignia')]"
            ".filter(e => getComputedStyle(e).display !== 'none' && e.style.visibility !== 'hidden')"
        )
        s.esperar(f"({visible}.length > 0)")
        self.assertEqual(
            s.eval("[...document.querySelectorAll('#etiquetas-mapa .etiqueta-insignia')].filter(e => e.dataset.oculta === '1').length"),
            0,
        )
        rect = s.eval(
            "(() => { const r=document.getElementById('mapa').getBoundingClientRect(); return [r.left,r.top,r.width,r.height]; })()"
        )
        cx, cy = rect[0] + rect[2] / 2, rect[1] + rect[3] / 2

        def arrastrar():
            s.send("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": cx, "y": cy, "buttons": 0})
            s.send("Input.dispatchMouseEvent", {"type": "mousePressed", "x": cx, "y": cy, "button": "left", "buttons": 1, "clickCount": 1})
            for i in range(1, 9):
                s.send("Input.dispatchMouseEvent", {"type": "mouseMoved", "x": cx - i * 10, "y": cy - i * 6, "button": "left", "buttons": 1})
                s.pump(0.03)
            s.send("Input.dispatchMouseEvent", {"type": "mouseReleased", "x": cx - 80, "y": cy - 48, "button": "left", "buttons": 0, "clickCount": 1})
            s.pump(0.6)

        arrastrar()
        s.esperar(f"({visible}.length > 0)")
        self.assertEqual(
            s.eval("[...document.querySelectorAll('#etiquetas-mapa .etiqueta-insignia')].filter(e => e.dataset.oculta === '1').length"),
            0,
        )

        s.eval("document.getElementById('btn-3d').click()")
        s.esperar("parseFloat(document.getElementById('mapa').dataset.pitch) > 45", timeout=20)
        s.pump(0.5)
        s.esperar(f"({visible}.length > 0)")
        self.assertEqual(
            s.eval("[...document.querySelectorAll('#etiquetas-mapa .etiqueta-insignia')].filter(e => e.dataset.oculta === '1').length"),
            0,
        )
        self.assertTrue(
            s.eval(
                "(() => { const m=document.getElementById('mapa').getBoundingClientRect();"
                " return [...document.querySelectorAll('#etiquetas-mapa .etiqueta-insignia')]"
                ".filter(e => getComputedStyle(e).display !== 'none')"
                ".every(e => { const r=e.getBoundingClientRect();"
                " return r.right > m.left && r.left < m.right && r.bottom > m.top && r.top < m.bottom; }); })()"
            )
        )

        arrastrar()
        s.esperar(f"({visible}.length > 0)")
        self.assertEqual(
            s.eval("[...document.querySelectorAll('#etiquetas-mapa .etiqueta-insignia')].filter(e => e.dataset.oculta === '1').length"),
            0,
        )
        self.assertEqual(s.errores_js(), [])

    def test_animacion_agua_mapa_principal(self):
        s = self.sesion
        s.esperar("document.getElementById('anio')?.textContent === '1575'", timeout=12)
        s.esperar("Number(document.getElementById('mapa').dataset.edificios) > 0")
        self.assertEqual(s.eval("document.getElementById('mapa').dataset.aguaAnimada"), "0")
        s.eval("document.getElementById('btn-capas').click()")
        s.esperar("document.getElementById('panel-capas').hidden === false")
        s.eval("document.getElementById('capa-100').click()")
        s.esperar("document.getElementById('capa-100').checked")
        s.esperar("document.getElementById('mapa').dataset.aguaAnimada === '1'")
        s.eval("document.getElementById('capa-100').click()")
        s.esperar("!document.getElementById('capa-100').checked")
        s.esperar("document.getElementById('mapa').dataset.aguaAnimada === '0'")
        s.eval("document.getElementById('capa-100').click()")
        s.esperar("document.getElementById('mapa').dataset.aguaAnimada === '1'")
        s.pulsar_tecla("Escape")
        s.esperar("document.getElementById('panel-capas').hidden === true")

        s.eval("document.getElementById('btn-comparar').click()")
        s.esperar("document.getElementById('panel-comparar') !== null")
        s.eval("document.getElementById('btn-vista-dividida').click()")
        s.esperar("document.querySelector('.vista-dividida') !== null")
        s.esperar("document.querySelectorAll('canvas.maplibregl-canvas').length === 2", timeout=12)
        s.esperar("document.querySelectorAll('.vista-dividida-mapa canvas').length === 1", timeout=12)
        s.pump(0.4)
        self.assertEqual(s.eval("document.getElementById('mapa').dataset.aguaAnimada"), "1")
        self.assertEqual(s.errores_js(), [])

    def test_sin_webgl_muestra_aviso(self):
        s = SesionNavegador(self.servidor.url, ("--disable-webgl", "--disable-webgl2"))
        try:
            s.esperar("document.getElementById('estado')?.classList.contains('visible')", timeout=12)
            texto = s.eval("document.getElementById('estado').textContent") or ""
            self.assertIn("WebGL", texto)
            self.assertFalse(s.eval("!!document.getElementById('__next_error__')"))
            self.assertTrue(s.eval("!!document.getElementById('titulo-corte')"))
        finally:
            s.cerrar()

    def test_hillshade_roto_oculta_terreno_y_avisa(self):
        s = SesionNavegador(
            self.servidor.url,
            blocked_urls=("*tile.openstreetmap.org/*", "*hillshade.webp*"),
        )
        try:
            s.esperar("document.getElementById('estado')?.classList.contains('visible')", timeout=12)
            texto = s.eval("document.getElementById('estado').textContent") or ""
            self.assertIn("relieve", texto.lower())
            self.assertFalse(s.eval("!!document.getElementById('__next_error__')"))
            self.assertEqual(s.eval("document.getElementById('mapa').dataset.terreno"), "oculto")
        finally:
            s.cerrar()


if __name__ == "__main__":
    unittest.main()
