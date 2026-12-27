import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))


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
        self.assertEqual(self.bd.construir_titulo([]), "")

    def test_etiqueta_bloque_y_grados(self):
        fila = {}
        for i in range(1, 6):
            fila[f"act_tex{i}"] = False
            fila[f"cadena{i}"] = None
            fila[f"altura{i}"] = None
            fila[f"angulo{i}"] = None
        fila.update(
            act_tex1=True,
            cadena1="BARRIO",
            altura1=9,
            angulo1=123,
            act_tex2=True,
            cadena2=" DEL ENCINO ",
            altura2=12,
            angulo2=450,
            act_tex3=False,
            cadena3="IGNORADO",
        )
        self.assertEqual(self.bd.etiqueta_bloque(fila), ("BARRIO DEL ENCINO", 12, 12.3))
        vacia = {k: (False if k.startswith("act_tex") else None) for k in fila}
        self.assertIsNone(self.bd.etiqueta_bloque(vacia))
        self.assertEqual(self.bd.grados(1234), 123.4)
        self.assertEqual(self.bd.grados(3600), 360.0)
        self.assertEqual(self.bd.grados(None), 0.0)

    def test_simbolos_config_por_ciudad(self):
        cfg = self.bd.CIUDADES["MEXICALI"]
        self.assertFalse(self.bd.es_simbolo_arco("012", 0, 0, cfg))
        self.assertFalse(self.bd.es_simbolo_polilinea("012", 2, 634000, 3614000, 634100, 3614100, cfg))
        for localidad, (arc_x, arc_y), bbox in [
            ("LAPAZ", (566207.8523015976, 2675304.8271980286), (565890, 2674748, 567511, 2674750)),
            ("CAMPECHE", (754378.378320694, 2202103.142250061), (754060, 2201547, 755682, 2201549)),
            ("SALTILLO", (290014.1980948448, 2825837.946281433), (289537, 2825003, 291970, 2825006)),
        ]:
            cfg = self.bd.CIUDADES[localidad]
            self.assertTrue(self.bd.es_simbolo_arco("012", arc_x, arc_y, cfg), localidad)
            self.assertFalse(self.bd.es_simbolo_arco("100", arc_x, arc_y, cfg), localidad)
            self.assertFalse(self.bd.es_simbolo_arco("012", arc_x + 1000, arc_y, cfg), localidad)
            x0, y0, x1, y1 = bbox
            self.assertTrue(self.bd.es_simbolo_polilinea("012", 2, x0, y0, x1, y1, cfg), localidad)
            self.assertFalse(self.bd.es_simbolo_polilinea("012", 3, x0, y0, x1, y1, cfg), localidad)
            self.assertFalse(self.bd.es_simbolo_polilinea("100", 2, x0, y0, x1, y1, cfg), localidad)

    def test_indice_de_ciudades(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            ciudades = [
                ("SALTILLO", "Coahuila"),
                ("CAMPECHE", "Campeche"),
                ("LAPAZ", "Baja California Sur"),
                ("MEXICALI", "Baja California"),
                ("AGUASCA", "Aguascalientes"),
            ]
            for localidad, nombre in ciudades:
                (out / localidad).mkdir()
                (out / localidad / "meta.json").write_text(
                    json.dumps({"ciudad": nombre, "localidad": localidad}), encoding="utf-8"
                )
            (out / "no-ciudad").mkdir()
            argv = sys.argv
            try:
                sys.argv = ["build_ciudades.py", "--out", str(out)]
                self.bi.main()
            finally:
                sys.argv = argv
            indice = json.loads((out / "ciudades.json").read_text(encoding="utf-8"))
            self.assertEqual(
                indice,
                [
                    {"id": "AGUASCA", "nombre": "Aguascalientes"},
                    {"id": "MEXICALI", "nombre": "Baja California"},
                    {"id": "LAPAZ", "nombre": "Baja California Sur"},
                    {"id": "CAMPECHE", "nombre": "Campeche"},
                    {"id": "SALTILLO", "nombre": "Coahuila"},
                ],
            )
            (out / "MEXICALI" / "meta.json").write_text(
                json.dumps({"ciudad": "Baja California", "localidad": "OTRA"}), encoding="utf-8"
            )
            try:
                sys.argv = ["build_ciudades.py", "--out", str(out)]
                with self.assertRaises(SystemExit):
                    self.bi.main()
            finally:
                sys.argv = argv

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
            (out / "meta.json").write_text('{"bounds": []}', encoding="utf-8")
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

            self.assertTrue((out / "meta.json").is_file())
            self.assertFalse((out / "hillshade-2.webp").exists())
            hill = json.loads((out / "hillshade.json").read_text(encoding="utf-8"))
            self.assertEqual([v["factor"] for v in hill["variantes"]], [0, 0.5, 1])
            urls = {v["url"] for v in hill["variantes"] if v["url"]}
            self.assertEqual(urls, {"hillshade-0.5.webp", "hillshade.webp"})
            for url in urls:
                self.assertGreater((out / url).stat().st_size, 0)
            ter = json.loads((out / "terreno.json").read_text(encoding="utf-8"))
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
            (out / "meta.json").write_text('{"bounds": []}', encoding="utf-8")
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
            (out / "meta.json").write_text('{"bounds": []}', encoding="utf-8")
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
            ter = json.loads((out / "terreno.json").read_text(encoding="utf-8"))
            self.assertEqual((ter["ancho"], ter["alto"]), (9, 9))
            self.assertEqual(ter["elevacionMin"], 1800)
            self.assertEqual(ter["elevacionMax"], 2200)
            self.assertLessEqual(ter["bounds"][0][1], -101.1)
            self.assertGreaterEqual(ter["bounds"][1][1], -100.9)
            self.assertEqual(list(base.glob(".data-*")), [])


if __name__ == "__main__":
    unittest.main()
