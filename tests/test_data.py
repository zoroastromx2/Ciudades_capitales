import json
import os
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
SITE = WEB / "out"
DATA = WEB / "public" / "data"
FUENTE_RAIZ = Path(os.environ["SIHCA_SOURCE"]) if os.environ.get("SIHCA_SOURCE") else None
FUENTE = FUENTE_RAIZ / "AGUASCA" if FUENTE_RAIZ else None
HAY_FUENTE = bool(FUENTE and FUENTE.is_dir())
ANIOS_ESPERADOS = ["1575", "1625", "1750", "1857", "1900", "1927", "1948", "1970", "1993"]
TITULOS_ESPERADOS = [
    "Villa de la Asunción",
    "Villa de Nuestra Señora de la Asunción de las Aguascalientes",
    "Villa de Aguascalientes",
    "Ciudad de Aguascalientes",
    "Ciudad de Aguascalientes",
    "Ciudad de Aguascalientes",
    "Ciudad de Aguascalientes",
    "Ciudad de Aguascalientes",
    "Ciudad de Aguascalientes",
]


def cargar_meta():
    return json.loads((DATA / "meta.json").read_text(encoding="utf-8"))


def cargar_corte(corte):
    return json.loads((DATA / "cortes" / f"{corte}.json").read_text(encoding="utf-8"))


def recorrer_coords(coords, fn):
    if isinstance(coords[0], (int, float)):
        fn(coords[0], coords[1])
        return
    for c in coords:
        recorrer_coords(c, fn)


class TestDatosGenerados(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.meta = cargar_meta()
        cls.cortes = {c["corte"]: cargar_corte(c["corte"]) for c in cls.meta["cortes"]}

    def test_archivos_base(self):
        for rel in [
            "package.json", "package-lock.json", "next.config.ts", "tsconfig.json",
            "app/page.tsx", "app/layout.tsx", "app/globals.css",
            "components/Mapa3D.tsx", "components/PanelCortes.tsx",
            "lib/capa3d.ts", "lib/capas.ts", "lib/capasVectoriales.ts", "lib/datos.ts",
            "lib/etiquetas.ts", "lib/mercator.ts", "lib/prismas.ts", "lib/terreno.ts", "lib/tipos.ts",
            "public/maplibre-gl-worker.js",
        ]:
            self.assertTrue((WEB / rel).is_file(), f"falta web/{rel}")
        for rel in [
            "data/meta.json", "data/cortes/01.json", "data/cortes/09.json",
            "data/hillshade.json", "data/hillshade.webp", "data/terreno.json",
        ]:
            self.assertTrue((WEB / "public" / rel).is_file(), f"falta web/public/{rel}")
        self.assertEqual(sorted(p.stem for p in (DATA / "cortes").glob("*.json")), [f"{i:02d}" for i in range(1, 10)])
        self.assertFalse((ROOT / "site").exists(), "el frontend viejo site/ debe estar retirado")

    def test_meta_y_anios(self):
        self.assertEqual(self.meta["ciudad"], "Aguascalientes")
        self.assertEqual(self.meta["localidad"], "AGUASCA")
        self.assertEqual(self.meta["crs_origen"], "EPSG:32613")
        self.assertEqual([c["corte"] for c in self.meta["cortes"]], [f"{i:02d}" for i in range(1, 10)])
        self.assertEqual([c["anio"] for c in self.meta["cortes"]], ANIOS_ESPERADOS)
        self.assertEqual([c["titulo"] for c in self.meta["cortes"]], TITULOS_ESPERADOS)
        (lat_min, lon_min), (lat_max, lon_max) = self.meta["bounds"]
        self.assertTrue(21.7 < lat_min < lat_max < 22.1)
        self.assertTrue(-102.5 < lon_min < lon_max < -102.1)
        capas = {c["layer"]: c for c in self.meta["capas"]}
        self.assertEqual(capas["012"]["nombre"], "Manzana")
        self.assertEqual(capas["100"]["nombre"], "Cuerpos de agua")
        self.assertEqual(capas["101"]["nombre"], "Río")
        self.assertEqual(len(capas), 62)

    def test_coordenadas_wgs84_y_bounds(self):
        (lat_min, lon_min), (lat_max, lon_max) = self.meta["bounds"]
        for corte, fc in self.cortes.items():
            self.assertEqual(fc["type"], "FeatureCollection")

            def revisar(lon, lat):
                self.assertTrue(-103.5 < lon < -102.0, f"lon rara en {corte}: {lon}")
                self.assertTrue(21.5 < lat < 22.3, f"lat rara en {corte}: {lat}")
                self.assertGreaterEqual(lon, lon_min - 0.001)
                self.assertLessEqual(lon, lon_max + 0.001)
                self.assertGreaterEqual(lat, lat_min - 0.001)
                self.assertLessEqual(lat, lat_max + 0.001)

            for f in fc["features"]:
                recorrer_coords(f["geometry"]["coordinates"], revisar)

    def test_recursos_locales_y_contexto(self):
        pkg = json.loads((WEB / "package.json").read_text(encoding="utf-8"))
        deps = {**pkg.get("dependencies", {}), **pkg.get("devDependencies", {})}
        for dep in ("next", "react", "react-dom", "maplibre-gl", "three", "typescript"):
            self.assertIn(dep, deps)
        for script in ("postinstall", "build", "typecheck", "lint", "test"):
            self.assertIn(script, pkg["scripts"])
        config = (WEB / "next.config.ts").read_text(encoding="utf-8")
        self.assertIn('output: "export"', config)
        self.assertIn("NEXT_PUBLIC_BASE_PATH", config)
        mapa = (WEB / "components" / "Mapa3D.tsx").read_text(encoding="utf-8")
        self.assertIn("tile.openstreetmap.org", mapa)
        self.assertIn("setWorkerUrl", mapa)
        self.assertIn("CapaManzanas3D", mapa)
        panel = (WEB / "components" / "PanelCortes.tsx").read_text(encoding="utf-8")
        for ident in (
            'id="chk-relieve"', 'id="chk-mapa-base"', 'id="btn-3d"',
            'id="slider-exageracion"', 'id="slider-relieve"', 'id="btn-play"',
            'id="capas"', "data-layer={capa.layer}",
        ):
            self.assertIn(ident, panel)
        self.assertIn("construirTerreno", mapa)
        self.assertIn("construirCapasVectoriales", mapa)
        self.assertIn("construirEtiquetas", mapa)
        self.assertIn("etiquetas-mapa", mapa)
        self.assertIn("setCapasVectoriales", (WEB / "lib" / "capa3d.ts").read_text(encoding="utf-8"))
        self.assertNotIn("chk-actualidad", panel)
        self.assertNotIn("chk-satelite", panel)
        self.assertTrue((WEB / "public" / "maplibre-gl-worker.js").is_file())

    def test_peso_sitio(self):
        total = sum(p.stat().st_size for p in (WEB / "public").rglob("*") if p.is_file())
        self.assertLess(total, 8 * 1024 * 1024, f"web/public pesa {total / 1048576:.2f} MB")

    def test_etiquetas_y_angulo_en_grados(self):
        fc01 = self.cortes["01"]
        etiquetas = {(f["properties"].get("tabla"), f["properties"].get("etiqueta")): f["properties"]
                     for f in fc01["features"] if "etiqueta" in f["properties"]}
        self.assertIn(("T", "A ZACATECAS"), etiquetas)
        self.assertEqual(etiquetas[("T", "A ZACATECAS")]["angulo"], 62.2)
        self.assertIn(("B", "BARRIO TRIANA"), etiquetas)
        self.assertEqual(etiquetas[("B", "BARRIO TRIANA")]["angulo"], 0.0)
        for fc in self.cortes.values():
            for f in fc["features"]:
                if "angulo" in f["properties"]:
                    self.assertGreaterEqual(f["properties"]["angulo"], 0.0)
                    self.assertLessEqual(f["properties"]["angulo"], 360.0)

    def test_manzana_crece(self):
        s01 = self.meta["cortes"][0]["stats"]["012"]
        s09 = self.meta["cortes"][8]["stats"]["012"]
        self.assertEqual(s01["n_pol"], 19)
        self.assertEqual(s01["area_ha"], 4.4)
        self.assertEqual(s09["n_pol"], 4933)
        self.assertEqual(s09["area_ha"], 3698.9)
        self.assertGreater(s09["n_pol"], s01["n_pol"])

    def test_config_ciudad_y_tile_dem(self):
        import sys
        sys.path.insert(0, str(ROOT / "scripts"))
        try:
            import build_context
            import build_data
        except ImportError as err:
            self.skipTest(f"faltan dependencias de build: {err}")

        self.assertIn("AGUASCA", build_data.CIUDADES)
        self.assertEqual(build_data.CIUDADES["AGUASCA"]["nombre"], "Aguascalientes")
        url, filename = build_context.tile_dem(self.meta["bounds"], 0.05)
        self.assertEqual(filename, "copernicus_N21_W103.tif")
        self.assertIn("Copernicus_DSM_COG_10_N21_00_W103_00_DEM", url)
        with self.assertRaises(SystemExit):
            build_context.tile_dem([[10.1, -102.1], [10.2, -102.0]], 0.05)

    def test_fondo_relieve(self):
        hill = json.loads((DATA / "hillshade.json").read_text(encoding="utf-8"))
        (lat_min, lon_min), (lat_max, lon_max) = hill["bounds"]
        self.assertTrue(21.6 < lat_min < lat_max < 22.2)
        self.assertTrue(-102.6 < lon_min < lon_max < -102.0)
        variantes = {v["factor"]: v["url"] for v in hill["variantes"]}
        self.assertEqual(sorted(variantes), [0, 0.5, 1, 1.5, 2])
        self.assertIsNone(variantes[0])
        self.assertEqual(variantes[1], "hillshade.webp")
        for factor in (0.5, 1, 1.5, 2):
            url = variantes[factor]
            self.assertTrue(url, f"falta url para factor {factor}")
            self.assertGreater((DATA / url).stat().st_size, 50_000, f"imagen muy chica: {url}")

    def test_terreno_3d(self):
        hill = json.loads((DATA / "hillshade.json").read_text(encoding="utf-8"))
        ter = json.loads((DATA / "terreno.json").read_text(encoding="utf-8"))
        self.assertEqual(ter["ancho"], 129)
        self.assertEqual(ter["alto"], 129)
        self.assertEqual(len(ter["elevaciones"]), 129 * 129)
        self.assertEqual(ter["bounds"], hill["bounds"])
        self.assertTrue(all(isinstance(v, int) for v in ter["elevaciones"]))
        self.assertEqual(ter["elevacionMin"], min(ter["elevaciones"]))
        self.assertEqual(ter["elevacionMax"], max(ter["elevaciones"]))
        self.assertTrue(1000 < ter["elevacionMin"] < ter["elevacionMax"] < 4000)
        self.assertTrue(ter["elevacionMin"] <= ter["elevacionBase"] <= ter["elevacionMax"])
        base_idx = (ter["alto"] // 2) * ter["ancho"] + ter["ancho"] // 2
        self.assertEqual(ter["elevacionBase"], ter["elevaciones"][base_idx])

    def test_simbolo_y_titulos_fuera_del_mapa(self):
        for corte_meta in self.meta["cortes"]:
            fc = self.cortes[corte_meta["corte"]]
            for f in fc["features"]:
                self.assertFalse(
                    f["properties"]["layer"] == "012" and f["geometry"]["type"] == "Point",
                    f"quedó un texto de título en el mapa del corte {corte_meta['corte']}",
                )

    @unittest.skipUnless(HAY_FUENTE, "define SIHCA_SOURCE con la carpeta EXPORT_GEO")
    def test_coordenadas_coinciden_con_fuente(self):
        import duckdb

        con = duckdb.connect()
        con.execute("LOAD spatial; SET geometry_always_xy = true;")
        d = (FUENTE / "09" / "parquet").as_posix()
        fc = self.cortes["09"]
        muestras = [
            f for f in fc["features"]
            if f["properties"].get("tabla") == "P" and f["properties"].get("num_id") is not None
        ][:15]

        def redondear(c):
            if isinstance(c[0], (int, float)):
                return [round(float(v), 6) for v in c]
            return [redondear(x) for x in c]

        self.assertGreater(len(muestras), 0)
        for f in muestras:
            row = con.execute(
                """SELECT ST_AsGeoJSON(ST_Transform(geometry, 'EPSG:32613', 'EPSG:4326'))
                   FROM read_parquet(?) WHERE layer = ? AND tabla = 'P' AND num_id = ?""",
                [f"{d}/poligonos.parquet", f["properties"]["layer"], f["properties"]["num_id"]],
            ).fetchone()
            self.assertIsNotNone(row)
            esperado = json.loads(row[0])
            self.assertEqual(
                redondear(f["geometry"]["coordinates"]),
                redondear(esperado["coordinates"]),
                f"coordenadas distintas para num_id={f['properties']['num_id']}",
            )

    @unittest.skipUnless(HAY_FUENTE, "define SIHCA_SOURCE con la carpeta EXPORT_GEO")
    def test_fidelidad_contra_fuente(self):
        import sys
        import duckdb

        sys.path.insert(0, str(ROOT / "scripts"))
        import build_data

        con = duckdb.connect()
        con.execute("LOAD spatial;")
        for corte_meta in self.meta["cortes"]:
            corte = corte_meta["corte"]
            d = (FUENTE / corte / "parquet").as_posix()
            fc = self.cortes[corte]

            # capas: nombres, colores y activo iguales a la fuente
            capas_src = {
                r[0]: {"nombre": r[1], "color": str(r[2]), "activo": bool(r[3])}
                for r in con.execute(
                    "SELECT layer, nombre, color, activo FROM read_parquet(?)",
                    [f"{d}/capas.parquet"],
                ).fetchall()
            }
            capas_gen = {
                c["layer"]: {"nombre": c["nombre"], "color": c["color"], "activo": c["activo"]}
                for c in corte_meta["capas"]
            }
            self.assertEqual(capas_gen, capas_src, f"capas distintas en corte {corte}")

            # años desde capas.corte_txt
            anio_src = con.execute(
                "SELECT DISTINCT corte_txt FROM read_parquet(?)", [f"{d}/capas.parquet"]
            ).fetchone()[0]
            self.assertEqual(corte_meta["anio"], str(anio_src))

            esperado = {}

            def sumar(layer, fam, n=1):
                k = (layer, fam)
                esperado[k] = esperado.get(k, 0) + n

            excluidos = 0
            for layer, n in con.execute(
                "SELECT layer, count(*) FROM read_parquet(?) GROUP BY 1", [f"{d}/poligonos.parquet"]
            ).fetchall():
                sumar(layer, "Polygon", n)
            for tabla in ("polilineas", "lineas", "arcos"):
                ruta = FUENTE / corte / "parquet" / f"{tabla}.parquet"
                if not ruta.is_file():
                    continue
                if tabla == "polilineas":
                    filas = con.execute(
                        """SELECT layer, n_vertices, ST_XMin(geometry), ST_YMin(geometry), ST_XMax(geometry), ST_YMax(geometry)
                           FROM read_parquet(?)""", [ruta.as_posix()]
                    ).fetchall()
                    for layer, nv, x0, y0, x1, y1 in filas:
                        if build_data.es_simbolo_polilinea(layer, nv, x0, y0, x1, y1):
                            excluidos += 1
                            continue
                        sumar(layer, "Line")
                elif tabla == "arcos":
                    filas = con.execute(
                        "SELECT layer, cuadro_x, cuadro_y FROM read_parquet(?)", [ruta.as_posix()]
                    ).fetchall()
                    for layer, cx, cy in filas:
                        if build_data.es_simbolo_arco(layer, cx, cy):
                            excluidos += 1
                            continue
                        sumar(layer, "Line")
                else:
                    for layer, n in con.execute(
                        "SELECT layer, count(*) FROM read_parquet(?) GROUP BY 1", [ruta.as_posix()]
                    ).fetchall():
                        sumar(layer, "Line", n)
            for tabla in ("rasgos", "textos"):
                ruta = FUENTE / corte / "parquet" / f"{tabla}.parquet"
                if not ruta.is_file():
                    continue
                if tabla == "textos":
                    filas = con.execute(
                        "SELECT layer, count(*) FROM read_parquet(?) GROUP BY 1", [ruta.as_posix()]
                    ).fetchall()
                    for layer, n in filas:
                        if layer == "012":
                            excluidos += n
                            continue
                        sumar(layer, "Point", n)
                else:
                    for layer, n in con.execute(
                        "SELECT layer, count(*) FROM read_parquet(?) GROUP BY 1", [ruta.as_posix()]
                    ).fetchall():
                        sumar(layer, "Point", n)
            # 13 polilíneas + 2 arcos del símbolo decorativo + textos del título (3 en 1625, 2 en el resto)
            self.assertEqual(excluidos, 13 + 2 + (3 if corte == "02" else 2), f"exclusiones en corte {corte}")
            ruta_b = FUENTE / corte / "parquet" / "bloques_texto.parquet"
            if ruta_b.is_file():
                filas = con.execute(
                    f"""SELECT layer, count(*) FROM read_parquet('{ruta_b.as_posix()}') WHERE
                        (act_tex1 AND coalesce(cadena1, '') <> '') OR
                        (act_tex2 AND coalesce(cadena2, '') <> '') OR
                        (act_tex3 AND coalesce(cadena3, '') <> '') OR
                        (act_tex4 AND coalesce(cadena4, '') <> '') OR
                        (act_tex5 AND coalesce(cadena5, '') <> '') GROUP BY 1"""
                ).fetchall()
                for layer, n in filas:
                    sumar(layer, "Point", n)

            generado = {}
            for f in fc["features"]:
                layer = f["properties"]["layer"]
                tipo = f["geometry"]["type"]
                fam = "Polygon" if tipo.startswith("Polygon") else ("Line" if "Line" in tipo else "Point")
                generado[(layer, fam)] = generado.get((layer, fam), 0) + 1
                self.assertIn(layer, capas_src, f"layer {layer} no está en capas del corte {corte}")

            self.assertEqual(generado, esperado, f"conteos distintos en corte {corte}")

            # stats y área de polígonos
            areas_src = {
                r[0]: float(r[1] or 0)
                for r in con.execute(
                    "SELECT layer, sum(ST_Area(geometry)) / 10000.0 FROM read_parquet(?) GROUP BY 1",
                    [f"{d}/poligonos.parquet"],
                ).fetchall()
            }
            for layer, st in corte_meta["stats"].items():
                n_pol = esperado.get((layer, "Polygon"), 0)
                n_line = esperado.get((layer, "Line"), 0)
                n_point = esperado.get((layer, "Point"), 0)
                self.assertEqual(st["n_pol"], n_pol, f"n_pol {layer} corte {corte}")
                self.assertEqual(st["n_line"], n_line, f"n_line {layer} corte {corte}")
                self.assertEqual(st["n_point"], n_point, f"n_point {layer} corte {corte}")
                self.assertEqual(st["n"], n_pol + n_line + n_point)
                self.assertAlmostEqual(st["area_ha"], round(areas_src.get(layer, 0.0), 1), places=1)

            self.assertEqual(corte_meta["stats"]["012"]["area_ha"], round(areas_src["012"], 1))


if __name__ == "__main__":
    unittest.main()
