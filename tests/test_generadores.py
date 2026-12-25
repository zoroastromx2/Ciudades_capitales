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
            raise unittest.SkipTest(f"faltan dependencias de build: {err}")
        cls.bc = build_context
        cls.bd = build_data
        cls.bi = build_ciudades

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

    def test_indice_de_ciudades(self):
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp)
            for localidad, nombre in [("MEXICALI", "Baja California"), ("AGUASCA", "Aguascalientes")]:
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


if __name__ == "__main__":
    unittest.main()
