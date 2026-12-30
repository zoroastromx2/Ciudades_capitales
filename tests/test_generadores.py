import gzip
import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))


def leer_gz(ruta: Path):
    return json.loads(gzip.decompress(ruta.read_bytes()).decode("utf-8"))


class TestGeneradores(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        try:
            import build_ciudades
            import build_context
            import build_data
        except ImportError as err:
            raise RuntimeError(f"faltan dependencias de build: {err}") from err
        cls.bc = build_context
        cls.bd = build_data
        cls.bi = build_ciudades

    def test_busqueda_normaliza_y_prioriza(self):
        self.assertEqual(
            self.bd.normalizar_busqueda("  BARRIO \n DEL  ENCINO "),
            "BARRIO DEL ENCINO",
        )
        self.assertEqual(self.bd.normalizar_busqueda(None), "")
        self.assertEqual(self.bd.prioridad_busqueda("100", "3", {"altura": 20}), 32.0)
        self.assertEqual(self.bd.prioridad_busqueda("100", "7", {"altura": "x"}), 15.0)
        self.assertEqual(self.bd.prioridad_busqueda("100", None, {}), 12.0)

    def test_construir_titulo(self):
        lineas = [
            (10, "VILLA DE NUESTRA SEÑORA DE LA ASUNCION"),
            (20, "EN EL AÑO DE 1625"),
        ]
        self.assertEqual(
            self.bd.construir_titulo(lineas),
            "Villa de Nuestra Señora de la Asunción",
        )
        self.assertEqual(
            self.bd.construir_titulo([(1, "VILLA DE AGUASCALIENTES ,;")]),
            "Villa de Aguascalientes",
        )
        self.assertEqual(
            self.bd.construir_titulo([(1, "CIUDAD DE HERMOSILLO EN EL AÑO 1895")]),
            "Ciudad de Hermosillo",
        )
        self.assertEqual(
            self.bd.construir_titulo([
                (2, "LA CIUDAD DE MEXICO TENOCHTITLAN"),
                (1, "EN EL AÑO DE 1519"),
            ]),
            "La Ciudad de México Tenochtitlan",
        )
        self.assertEqual(
            self.bd.construir_titulo([
                (2, "LA CIUDAD DE MEXICO"),
                (1, "EN EL AÐO DE 1994"),
            ]),
            "La Ciudad de México",
        )
        self.assertEqual(
            self.bd.construir_titulo([
                (4, "LA MUY NOBLE INSIGNE"),
                (3, "MUY LEAL E IMPERIAL"),
                (2, "CIUDAD DE MEXICO"),
                (1, "EN EL AÑO DE 1555"),
            ]),
            "La Muy Noble Insigne Muy Leal e Imperial Ciudad de México",
        )
        self.assertEqual(
            self.bd.normalizar_busqueda("  ESTACI¾N   CENTRAL "),
            "ESTACIÓN CENTRAL",
        )
        self.assertEqual(
            self.bd.construir_titulo([(1, "CIUDAD DE GUADALAJARA EN EL AÑO DE 1595")]),
            "Ciudad de Guadalajara",
        )
        self.assertEqual(
            self.bd.construir_titulo([(1, "CIUDAD DE MONTERREY EN EL AÑO DE 1765")]),
            "Ciudad de Monterrey",
        )
        self.assertEqual(
            self.bd.construir_titulo(
                [(1, "CIUDAD MONTERREY EN EL AÑO DE 1993")],
                self.bd.CIUDADES["MONTERRE"]["correcciones_titulo"],
            ),
            "Ciudad de Monterrey",
        )
        self.assertEqual(self.bd.reparar_texto("CIG■EÑA"), "CIGÜEÑA")
        self.assertEqual(self.bd.reparar_texto("PING■INO"), "PINGÜINO")
        self.assertEqual(self.bd.reparar_texto("PRIV. JAG■EY"), "PRIV. JAGÜEY")
        self.assertEqual(self.bd.normalizar_color("249"), "7")
        self.assertEqual(self.bd.normalizar_color("253"), "3")
        self.assertEqual(self.bd.normalizar_color("251"), "5")
        self.assertEqual(self.bd.normalizar_color("250"), "6")
        self.assertEqual(self.bd.normalizar_color("221"), "35")
        self.assertEqual(self.bd.normalizar_color("226"), "30")
        self.assertEqual(self.bd.normalizar_color("241"), "15")
        self.assertEqual(self.bd.normalizar_color("7"), "7")
        self.assertEqual(self.bd.construir_titulo([]), "")

    def test_grados(self):
        self.assertEqual(self.bd.grados(1234), 123.4)
        self.assertEqual(self.bd.grados(3600), 360.0)
        self.assertEqual(self.bd.grados(None), 0.0)
        self.assertFalse(hasattr(self.bd, "etiqueta_bloque"))
        fuente = (ROOT / "scripts" / "build_data.py").read_text(encoding="utf-8")
        self.assertNotIn("bloques_texto", fuente)

    def test_simbolos_config_por_ciudad(self):
        cfg = self.bd.CIUDADES["MEXICALI"]
        self.assertFalse(self.bd.es_simbolo_arco("012", 0, 0, cfg))
        self.assertFalse(self.bd.es_simbolo_polilinea("012", 2, 634000, 3614000, 634100, 3614100, cfg))
        for localidad, (arc_x, arc_y), bbox in [
            ("LAPAZ", (566207.8523015976, 2675304.8271980286), (565890, 2674748, 567511, 2674750)),
            ("CAMPECHE", (754378.378320694, 2202103.142250061), (754060, 2201547, 755682, 2201549)),
            ("SALTILLO", (290014.1980948448, 2825837.946281433), (289537, 2825003, 291970, 2825006)),
            ("HERMOSIL", (493178.29635190964, 3224244.514842987), (492800, 3222850, 494550, 3224250)),
        ]:
            cfg = self.bd.CIUDADES[localidad]
            self.assertTrue(self.bd.es_simbolo_arco("012", arc_x, arc_y, cfg), localidad)
            self.assertFalse(self.bd.es_simbolo_arco("100", arc_x, arc_y, cfg), localidad)
            self.assertFalse(self.bd.es_simbolo_arco("012", arc_x + 1000, arc_y, cfg), localidad)
            x0, y0, x1, y1 = bbox
            self.assertTrue(self.bd.es_simbolo_polilinea("012", 2, x0, y0, x1, y1, cfg), localidad)
            self.assertFalse(self.bd.es_simbolo_polilinea("012", 3, x0, y0, x1, y1, cfg), localidad)
            self.assertFalse(self.bd.es_simbolo_polilinea("100", 2, x0, y0, x1, y1, cfg), localidad)

        cfg_cdmx = self.bd.CIUDADES["CDMX"]
        self.assertEqual(cfg_cdmx["fuente"], "Distrito")
        self.assertEqual(cfg_cdmx["slug"], "cdmx")
        self.assertTrue(
            self.bd.es_simbolo_arco("012", 487954.4156, 2151421.8641, cfg_cdmx, "01")
        )
        self.assertFalse(
            self.bd.es_simbolo_arco("012", 487954.4156, 2151421.8641, cfg_cdmx, "02")
        )
        self.assertTrue(
            self.bd.es_simbolo_polilinea(
                "012", 2, 487700, 2150650, 488700, 2151450, cfg_cdmx, "01"
            )
        )
        self.assertTrue(
            self.bd.es_simbolo_polilinea(
                "012", 2, 481600, 2151380, 482740, 2152300, cfg_cdmx, "10"
            )
        )
        self.assertTrue(
            self.bd.es_simbolo_polilinea(
                "012", 2, 489100, 2152900, 491700, 2153500, cfg_cdmx, "11"
            )
        )
        self.assertFalse(
            self.bd.es_simbolo_polilinea(
                "012", 2, 489100, 2152900, 491700, 2153500, cfg_cdmx, "12"
            )
        )

        cfg_gdl = self.bd.CIUDADES["GUADALA"]
        self.assertEqual(cfg_gdl["nombre"], "Guadalajara")
        self.assertTrue(
            self.bd.es_simbolo_arco("012", 666753.7, 2294100.9, cfg_gdl)
        )
        self.assertTrue(
            self.bd.es_simbolo_polilinea(
                "012", 2, 666300, 2292600, 668200, 2294200, cfg_gdl
            )
        )
        self.assertFalse(
            self.bd.es_simbolo_polilinea(
                "100", 2, 666300, 2292600, 668200, 2294200, cfg_gdl, "01"
            )
        )
        cfg_mty = self.bd.CIUDADES["MONTERRE"]
        self.assertEqual(cfg_mty["nombre"], "Monterrey")
        for corte, rect in [
            ("01", (359220, 2855780, 360960, 2856180)),
            ("07", (358760, 2859380, 360490, 2859780)),
        ]:
            x0, y0, x1, y1 = rect
            self.assertTrue(
                self.bd.es_simbolo_polilinea("012", 2, x0, y0, x1, y1, cfg_mty, corte)
            )
        self.assertFalse(
            self.bd.es_simbolo_polilinea(
                "012", 2, 358760, 2859380, 360490, 2859780, cfg_mty, "01"
            )
        )
        self.assertEqual(
            [(c["nombre"], c.get("aliases")) for c in self.bd.CIUDADES.values() if c.get("aliases")],
            [
                ("Mexicali", ("baja-california",)),
                ("La Paz", ("baja-california-sur",)),
                ("Saltillo", ("coahuila",)),
                ("Hermosillo", ("sonora",)),
            ],
        )

    def test_indice_de_ciudades(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            ciudades = [
                ("SALTILLO", "Saltillo", None, ["coahuila"]),
                ("HERMOSIL", "Hermosillo", None, ["sonora"]),
                ("CAMPECHE", "Campeche", None, None),
                ("LAPAZ", "La Paz", None, ["baja-california-sur"]),
                ("MEXICALI", "Mexicali", None, ["baja-california"]),
                ("AGUASCA", "Aguascalientes", None, None),
                ("CDMX", "Ciudad de México", "cdmx", None),
                ("GUADALA", "Guadalajara", None, None),
                ("MONTERRE", "Monterrey", None, None),
            ]
            for localidad, nombre, slug, aliases in ciudades:
                (out / localidad).mkdir()
                meta = {"ciudad": nombre, "localidad": localidad}
                if slug:
                    meta["slug"] = slug
                if aliases:
                    meta["aliases"] = aliases
                (out / localidad / "meta.json.gz").write_bytes(
                    gzip.compress(json.dumps(meta).encode("utf-8"), mtime=0)
                )
            (out / "no-ciudad").mkdir()
            argv = sys.argv
            try:
                sys.argv = ["build_ciudades.py", "--out", str(out)]
                self.bi.main()
            finally:
                sys.argv = argv
            self.assertFalse((out / "ciudades.json").exists())
            indice = leer_gz(out / "ciudades.json.gz")
            self.assertEqual(
                indice,
                [
                    {"id": "AGUASCA", "nombre": "Aguascalientes"},
                    {"id": "MEXICALI", "nombre": "Mexicali", "aliases": ["baja-california"]},
                    {"id": "LAPAZ", "nombre": "La Paz", "aliases": ["baja-california-sur"]},
                    {"id": "CAMPECHE", "nombre": "Campeche"},
                    {"id": "SALTILLO", "nombre": "Saltillo", "aliases": ["coahuila"]},
                    {"id": "HERMOSIL", "nombre": "Hermosillo", "aliases": ["sonora"]},
                    {"id": "CDMX", "nombre": "Ciudad de México", "slug": "cdmx"},
                    {"id": "GUADALA", "nombre": "Guadalajara"},
                    {"id": "MONTERRE", "nombre": "Monterrey"},
                ],
            )
            (out / "MEXICALI" / "meta.json.gz").write_bytes(
                gzip.compress(
                    json.dumps({"ciudad": "Mexicali", "localidad": "OTRA"}).encode("utf-8"),
                    mtime=0,
                )
            )
            try:
                sys.argv = ["build_ciudades.py", "--out", str(out)]
                with self.assertRaises(SystemExit):
                    self.bi.main()
            finally:
                sys.argv = argv

    def test_escribir_json_gz_determinista(self):
        from publicacion import escribir_json_gz, leer_json_gz

        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            a = base / "a.json.gz"
            b = base / "b.json.gz"
            payload = {"texto": "México", "lista": [1, 2, 3]}
            escribir_json_gz(a, payload)
            escribir_json_gz(b, payload)
            self.assertEqual(a.read_bytes(), b.read_bytes())
            self.assertEqual(leer_json_gz(a), payload)
            self.assertEqual(a.read_bytes()[4:8], b"\x00\x00\x00\x00")
            self.assertEqual(list(base.glob("*.part")), [])

    def test_redondear_coords(self):
        red = self.bd.redondear_coords([[-102.12345678, 21.98765432], [1, 2]])
        self.assertAlmostEqual(red[0][0], -102.123457, places=6)
        self.assertAlmostEqual(red[0][1], 21.987654, places=6)
        self.assertEqual(red[1], [1.0, 2.0])

    def test_construir_contexto_genera_variantes_y_terreno(self):
        import numpy as np
        import rasterio
        from rasterio.transform import from_origin

        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            cache = base / "cache"
            cache.mkdir()
            out = base / "data"
            out.mkdir()
            (out / "meta.json.gz").write_bytes(
                gzip.compress(b'{"bounds": []}', mtime=0)
            )
            (out / "hillshade-2.webp").write_bytes(b"viejo")

            tile = cache / "copernicus_N21_W103.tif"
            datos = np.linspace(1800, 2200, 20 * 20, dtype="float32").reshape(20, 20)
            with rasterio.open(
                tile,
                "w",
                driver="GTiff",
                height=20,
                width=20,
                count=1,
                dtype="float32",
                crs="EPSG:4326",
                transform=from_origin(-103, 22, 0.05, 0.05),
            ) as dst:
                dst.write(datos, 1)

            self.bc.construir_contexto(
                out,
                [[21.2, -102.8], [21.8, -102.2]],
                cache,
                pad=0.05,
                factores=(0.5, 1.0),
                grid_terreno=9,
            )

            self.assertTrue((out / "meta.json.gz").is_file())
            self.assertFalse((out / "meta.json").exists())
            self.assertFalse((out / "hillshade-2.webp").exists())
            self.assertFalse((out / "hillshade.json").exists())
            self.assertFalse((out / "terreno.json").exists())
            hill = leer_gz(out / "hillshade.json.gz")
            self.assertEqual([v["factor"] for v in hill["variantes"]], [0, 0.5, 1])
            urls = {v["url"] for v in hill["variantes"] if v["url"]}
            self.assertEqual(urls, {"hillshade-0.5.webp", "hillshade.webp"})
            for url in urls:
                self.assertGreater((out / url).stat().st_size, 0)
            ter = leer_gz(out / "terreno.json.gz")
            self.assertEqual((ter["ancho"], ter["alto"]), (9, 9))
            self.assertEqual(len(ter["elevaciones"]), 81)
            self.assertEqual(list(base.glob(".data-*")), [])

    def test_cli_de_contexto_requiere_out(self):
        argv = sys.argv
        try:
            sys.argv = ["build_context.py"]
            with self.assertRaises(SystemExit):
                self.bc.main()
        finally:
            sys.argv = argv

    def test_mosaico_falla_si_falta_cobertura(self):
        import numpy as np
        import rasterio
        from rasterio.transform import from_origin

        bounds = [[25.3, -101.08], [25.5, -100.9]]
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            cache = base / "cache"
            cache.mkdir()
            out = base / "data"
            out.mkdir()
            (out / "meta.json.gz").write_bytes(
                gzip.compress(b'{"bounds": []}', mtime=0)
            )
            for lon0, tag, ancho in [(-102, "W102", 10), (-100.5, "W101", 10)]:
                with rasterio.open(
                    cache / f"copernicus_N25_{tag}.tif",
                    "w",
                    driver="GTiff",
                    height=20,
                    width=ancho,
                    count=1,
                    dtype="float32",
                    crs="EPSG:4326",
                    transform=from_origin(lon0, 26, 0.05, 0.05),
                ) as dst:
                    dst.write(np.full((20, ancho), 2000.0, dtype="float32"), 1)
            with self.assertRaises(self.bc.ErrorCoberturaDem):
                self.bc.construir_contexto(
                    out,
                    bounds,
                    cache,
                    pad=0.05,
                    factores=(1.0,),
                    grid_terreno=9,
                )

    def test_construir_contexto_con_mosaico_de_dos_tiles(self):
        import numpy as np
        import rasterio
        from rasterio.transform import from_origin

        bounds = [[25.3, -100.9], [25.5, -100.7]]
        tiles = self.bc.tiles_dem(bounds, 0.05)
        self.assertEqual(
            [nombre for _, nombre in tiles],
            ["copernicus_N25_W101.tif"],
        )
        bounds = [[25.3, -101.08], [25.5, -100.9]]
        tiles = self.bc.tiles_dem(bounds, 0.05)
        self.assertEqual(
            [nombre for _, nombre in tiles],
            ["copernicus_N25_W102.tif", "copernicus_N25_W101.tif"],
        )
        with self.assertRaises(SystemExit):
            self.bc.tile_dem(bounds, 0.05)

        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            cache = base / "cache"
            cache.mkdir()
            out = base / "data"
            out.mkdir()
            (out / "meta.json.gz").write_bytes(
                gzip.compress(b'{"bounds": []}', mtime=0)
            )
            for lon0, tag, valor in [(-102, "W102", 1800.0), (-101, "W101", 2200.0)]:
                with rasterio.open(
                    cache / f"copernicus_N25_{tag}.tif",
                    "w",
                    driver="GTiff",
                    height=20,
                    width=20,
                    count=1,
                    dtype="float32",
                    crs="EPSG:4326",
                    transform=from_origin(lon0, 26, 0.05, 0.05),
                ) as dst:
                    dst.write(np.full((20, 20), valor, dtype="float32"), 1)
            self.bc.construir_contexto(
                out,
                bounds,
                cache,
                pad=0.05,
                factores=(1.0,),
                grid_terreno=9,
            )
            ter = leer_gz(out / "terreno.json.gz")
            self.assertEqual((ter["ancho"], ter["alto"]), (9, 9))
            self.assertEqual(ter["elevacionMin"], 1800)
            self.assertEqual(ter["elevacionMax"], 2200)
            self.assertLessEqual(ter["bounds"][0][1], -101.1)
            self.assertGreaterEqual(ter["bounds"][1][1], -100.9)
            self.assertEqual(list(base.glob(".data-*")), [])


if __name__ == "__main__":
    unittest.main()
