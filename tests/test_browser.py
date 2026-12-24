import json
import os
import shutil
import socket
import subprocess
import tempfile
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
SITE = ROOT / "site"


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


class SesionNavegador:
    def __init__(self):
        self.perfil = tempfile.TemporaryDirectory(prefix="sihca-chrome-")
        s = socket.socket()
        s.bind(("127.0.0.1", 0))
        self.puerto = s.getsockname()[1]
        s.close()
        url = (SITE / "index.html").resolve().as_uri()
        self.stderr_path = Path(self.perfil.name) / "chrome-stderr.log"
        with open(self.stderr_path, "wb") as errfile:
            self.proc = subprocess.Popen(
                [
                    CHROME,
                    "--headless=new",
                    "--disable-gpu",
                    "--no-sandbox",
                    "--disable-dev-shm-usage",
                    "--disable-extensions",
                    "--disable-background-networking",
                    "--no-first-run",
                    "--no-default-browser-check",
                    "--hide-scrollbars",
                    "--remote-debugging-address=127.0.0.1",
                    f"--remote-debugging-port={self.puerto}",
                    "--remote-allow-origins=*",
                    f"--user-data-dir={self.perfil.name}",
                    "--window-size=1440,900",
                    url,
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
                with urllib.request.urlopen(f"http://127.0.0.1:{self.puerto}/json", timeout=restante) as r:
                    paginas = [t for t in json.load(r) if t.get("type") == "page"]
                if paginas:
                    self.ws = websocket.create_connection(paginas[0]["webSocketDebuggerUrl"], timeout=10)
                    break
            except Exception:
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
            if os.environ.get("SIHCA_ALLOW_BROWSER_SKIP") == "1":
                raise unittest.SkipTest(mensaje)
            raise AssertionError(mensaje)
        self.send("Page.enable")
        self.send("Runtime.enable")
        self.send("Log.enable")
        self.send("Network.enable")
        # Bloquear tiles OSM hace determinista la prueba de respaldo sin depender de internet.
        self.send("Network.setBlockedURLs", {"urls": ["*tile.openstreetmap.org/*"]})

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

    def eval(self, expr):
        r = self.send("Runtime.evaluate", {"expression": expr, "returnByValue": True})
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

    def errores_js(self):
        salida = []
        for ev in self.events:
            if ev.get("method") == "Runtime.exceptionThrown":
                det = ev["params"]["exceptionDetails"]
                salida.append(det.get("exception", {}).get("description") or det.get("text"))
            elif ev.get("method") == "Runtime.consoleAPICalled" and ev["params"].get("type") == "error":
                salida.append("console.error: " + str([a.get("value") for a in ev["params"].get("args", [])]))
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
            self.proc.kill()
        self.perfil.cleanup()


@unittest.skipUnless(HAY_WEBSOCKET and CHROME, "requiere Chrome y websocket-client")
class TestNavegador(unittest.TestCase):
    def setUp(self):
        self.sesion = SesionNavegador()

    def tearDown(self):
        try:
            self.sesion.cerrar()
        except Exception:
            pass

    def test_flujo_principal(self):
        s = self.sesion
        s.esperar("document.getElementById('titulo-corte').textContent === 'Villa de la Asunción'")
        s.esperar("document.querySelectorAll('.leaflet-image-layer').length === 1")
        self.assertEqual(s.eval("document.getElementById('anio').textContent"), "1575")
        self.assertTrue(s.eval("document.getElementById('chk-relieve').checked"))
        self.assertFalse(s.eval("document.getElementById('chk-mapa-base').checked"))

        # Cambiar a 1993
        s.eval("(() => { const el=document.getElementById('slider'); el.value='8'; el.dispatchEvent(new Event('input',{bubbles:true})); })()")
        s.esperar("document.getElementById('anio').textContent === '1993'")
        self.assertEqual(s.eval("document.getElementById('titulo-corte').textContent"), "Ciudad de Aguascalientes")
        self.assertEqual(s.eval("document.getElementById('resumen-manzanas').textContent"), "4,933")
        self.assertFalse(s.eval("document.getElementById('estado').classList.contains('visible')"))

        # Encender Calle: se crean etiquetas y la colisión oculta algunas
        s.eval("""(() => {
          const fila = [...document.querySelectorAll('#capas .capa')].find(l => l.querySelector('.capa-nombre').textContent === 'Calle');
          fila.querySelector('input').click();
        })()""")
        s.esperar("document.querySelectorAll('#mapa .etiqueta-texto').length > 1000", timeout=10)
        datos = s.eval("""(() => {
          const sp = [...document.querySelectorAll('#mapa .etiqueta-texto')];
          const vis = sp.filter(x => x.style.display !== 'none');
          const street = vis.find(x => x.dataset.altura === '7' && x.textContent.startsWith('C.'));
          return {total: sp.length, visibles: vis.length, ejemplo: street ? street.textContent : null};
        })()""")
        self.assertGreater(datos["visibles"], 50)
        self.assertLess(datos["visibles"], datos["total"])
        self.assertIsNotNone(datos["ejemplo"])

        # Tamaño de etiqueta: fijo al acercar, se encoge al alejar
        tamaño = "(() => { const s=[...document.querySelectorAll('#mapa .etiqueta-texto')].find(x => x.style.display !== 'none' && x.dataset.altura === '7'); return s ? parseFloat(getComputedStyle(s).fontSize) : null; })()"
        inicial = s.esperar(tamaño)
        s.eval("document.querySelector('.leaflet-control-zoom-in').click()")
        s.pump(0.8)
        self.assertAlmostEqual(s.esperar(tamaño), inicial, places=2)
        for _ in range(3):
            s.eval("document.querySelector('.leaflet-control-zoom-out').click()")
            s.pump(0.6)
        s.pump(0.5)
        alejado = s.eval(tamaño)
        self.assertIsNotNone(alejado)
        self.assertLess(alejado, inicial)

        # Mapa base bloqueado -> debe caer al relieve local con aviso visible
        s.eval("document.getElementById('chk-mapa-base').click()")
        s.esperar(
            "!document.getElementById('chk-mapa-base').checked && document.getElementById('chk-relieve').checked",
            timeout=8,
        )
        self.assertTrue(s.eval("document.getElementById('estado').classList.contains('visible')"))
        self.assertIn("mapa base", s.eval("document.getElementById('estado').textContent").lower())
        self.assertEqual(s.eval("document.querySelectorAll('.leaflet-image-layer').length"), 1)

        # Reproducción: avanza un corte y pausa
        s.eval("(() => { const el=document.getElementById('slider'); el.value='0'; el.dispatchEvent(new Event('input',{bubbles:true})); })()")
        s.esperar("document.getElementById('anio').textContent === '1575'")
        s.eval("document.getElementById('btn-play').click()")
        s.esperar("document.getElementById('anio').textContent !== '1575'", timeout=8)
        self.assertIn("Pausar", s.eval("document.getElementById('btn-play').textContent"))
        s.eval("document.getElementById('btn-play').click()")
        self.assertIn("Reproducir", s.eval("document.getElementById('btn-play').textContent"))

        self.assertEqual(s.errores_js(), [])


if __name__ == "__main__":
    unittest.main()
