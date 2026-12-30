import gzip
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


CIUDADES_ESPERADAS = [
    {"id": "AGUASCA", "nombre": "Aguascalientes"},
    {"id": "MEXICALI", "nombre": "Mexicali", "aliases": ["baja-california"]},
    {"id": "LAPAZ", "nombre": "La Paz", "aliases": ["baja-california-sur"]},
    {"id": "CAMPECHE", "nombre": "Campeche"},
    {"id": "SALTILLO", "nombre": "Saltillo", "aliases": ["coahuila"]},
    {"id": "HERMOSIL", "nombre": "Hermosillo", "aliases": ["sonora"]},
    {"id": "CDMX", "nombre": "Ciudad de México", "slug": "cdmx"},
    {"id": "GUADALA", "nombre": "Guadalajara"},
    {"id": "MONTERRE", "nombre": "Monterrey"},
]
CORTES_ESPERADOS = {
    "AGUASCA": [f"{i:02d}" for i in range(1, 10)],
    "MEXICALI": ["01", "02", "03", "04", "05", "06"],
    "LAPAZ": ["02", "03", "04", "05", "08", "09", "10", "11"],
    "CAMPECHE": ["01", "02", "03", "04", "05", "06", "07"],
    "SALTILLO": ["01", "02", "03", "04", "05", "06", "07", "08"],
    "HERMOSIL": ["01", "02", "03", "04", "05", "06", "07", "08"],
    "CDMX": [f"{i:02d}" for i in range(1, 14)],
    "GUADALA": ["01", "03", "04", "06", "08", "10", "12", "14", "17"],
    "MONTERRE": ["01", "02", "03", "04", "05", "06", "07"],
}
CDMX_TITULOS = [
    "La Ciudad de México Tenochtitlan",
    "La Ciudad de Temistitan",
    *["La Muy Noble Insigne Muy Leal e Imperial Ciudad de México"] * 4,
    *["La Ciudad de México"] * 7,
]
CDMX_ANIOS = [
    "1519", "1524", "1555", "1628", "1753", "1793",
    "1853", "1867", "1880", "1910", "1942", "1971", "1993",
]
CDMX_CAPAS_POR_CORTE = [18, 19, 28, 29, 35, 40, 45, 49, 49, 51, 65, 81, 106]
CORTES_MEXICALI = CORTES_ESPERADOS["MEXICALI"]
ANIOS_MEXICALI = ["1902", "1932", "1949", "1968", "1975", "1993"]
CIUDADES_NUEVAS = {
    "LAPAZ": {
        "ciudad": "La Paz",
        "aliases": ["baja-california-sur"],
        "crs": "EPSG:32612",
        "anios": ["1886", "1907", "1932", "1944", "1965", "1973", "1981", "1993"],
        "titulos": ["La Paz", "La Paz"] + ["Ciudad de la Paz"] * 6,
        "bounds": ((24.0, 24.25), (-110.5, -110.15)),
        "capas": 66,
        "stats_012": ((190, 158.7), (2796, 2141.5)),
    },
    "CAMPECHE": {
        "ciudad": "Campeche",
        "crs": "EPSG:32615",
        "anios": ["1658", "1690", "1779", "1902", "1962", "1977", "1993"],
        "titulos": [
            "Villa de San Francisco de Campeche",
            "Villa de San Francisco de Campeche",
            "Ciudad de San Francisco de Campeche",
            "Ciudad de Campeche",
            "Ciudad de Campeche",
            "Ciudad de Campeche",
            "Ciudad de Campeche",
        ],
        "bounds": ((19.7, 20.0), (-90.7, -90.4)),
        "capas": 67,
        "stats_012": ((88, 14.0), (2314, 2819.5)),
    },
    "SALTILLO": {
        "ciudad": "Saltillo",
        "aliases": ["coahuila"],
        "crs": "EPSG:32614",
        "anios": ["1835", "1878", "1902", "1917", "1926", "1948", "1971", "1993"],
        "titulos": ["La Villa de Saltillo"] + ["Ciudad de Saltillo"] * 7,
        "bounds": ((25.2, 25.7), (-101.2, -100.7)),
        "capas": 50,
        "stats_012": ((104, 158.1), (6230, 3648.1)),
    },
    "HERMOSIL": {
        "ciudad": "Hermosillo",
        "aliases": ["sonora"],
        "crs": "EPSG:32612",
        "anios": ["1748", "1783", "1835", "1895", "1916", "1947", "1966", "1993"],
        "titulos": [
            "Real Precidio de San Pedro de la Conquista del Pitic",
            "Villa del Pitic",
        ] + ["Ciudad de Hermosillo"] * 6,
        "bounds": ((28.9, 29.25), (-111.2, -110.75)),
        "capas": 72,
        "stats_012": ((19, 0.9), (7113, 4022.2)),
    },
    "CDMX": {
        "ciudad": "Ciudad de México",
        "crs": "EPSG:32614",
        "anios": CDMX_ANIOS,
        "titulos": CDMX_TITULOS,
        "bounds": ((19.1, 19.65), (-99.4, -98.9)),
        "capas": 136,
        "stats_012": ((5713, 130.9), (49222, 45064.2)),
    },
    "GUADALA": {
        "ciudad": "Guadalajara",
        "crs": "EPSG:32613",
        "anios": ["1595", "1745", "1800", "1863", "1896", "1920", "1942", "1960", "1993"],
        "titulos": ["Ciudad de Guadalajara"] * 9,
        "bounds": ((20.5, 20.8), (-103.5, -103.2)),
        "capas": 75,
        "stats_012": ((43, 27.7), (12265, 8165.9)),
    },
    "MONTERRE": {
        "ciudad": "Monterrey",
        "crs": "EPSG:32614",
        "anios": ["1765", "1846", "1894", "1922", "1945", "1970", "1993"],
        "titulos": ["Ciudad de Monterrey"] * 7,
        "bounds": ((25.4, 25.9), (-100.5, -100.1)),
        "capas": 67,
        "stats_012": ((190, 1.3), (11100, 6112.7)),
    },
}
ELEVACIONES_ESPERADAS = {
    "AGUASCA": (1000, 4000),
    "MEXICALI": (-100, 1000),
    "LAPAZ": (-100, 1000),
    "CAMPECHE": (-100, 300),
    "SALTILLO": (500, 4000),
    "HERMOSIL": (0, 1000),
    "CDMX": (2000, 4200),
    "GUADALA": (500, 3500),
    "MONTERRE": (0, 3500),
}


def leer_json_gz(ruta):
    return json.loads(gzip.decompress(Path(ruta).read_bytes()).decode("utf-8"))


def cargar_ciudades():
    return leer_json_gz(DATA / "ciudades.json.gz")


def cargar_meta(localidad="AGUASCA"):
    return leer_json_gz(DATA / localidad / "meta.json.gz")


def cargar_corte(corte, localidad="AGUASCA"):
    return leer_json_gz(DATA / localidad / "cortes" / f"{corte}.json.gz")


def cargar_busqueda(localidad="AGUASCA"):
    return leer_json_gz(DATA / localidad / "buscar.json.gz")


def cargar_hillshade(localidad="AGUASCA"):
    return leer_json_gz(DATA / localidad / "hillshade.json.gz")


def cargar_terreno(localidad="AGUASCA"):
    return leer_json_gz(DATA / localidad / "terreno.json.gz")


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
            "app/page.tsx", "app/layout.tsx", "app/globals.css", "app/manifest.ts",
            "components/Mapa3D.tsx", "components/PanelCortes.tsx", "components/PanelCapas.tsx",
            "components/BuscadorHistorico.tsx", "components/FichaEdificio.tsx",
            "components/DialogoFuentes.tsx",
            "lib/capa3d.ts", "lib/capas.ts", "lib/capasVectoriales.ts", "lib/datos.ts",
            "lib/busqueda.ts", "lib/edificios.ts", "lib/etiquetas.ts", "lib/fachadas.ts",
            "lib/mercator.ts", "lib/oclusion.ts", "lib/sombra.ts", "lib/terreno.ts",
            "lib/tipos.ts", "lib/urlCiudad.ts",
            "public/maplibre-gl-worker.js", "public/iconos/icon-192.png",
            "public/iconos/icon-512.png", "public/iconos/icon-maskable-512.png",
        ]:
            self.assertTrue((WEB / rel).is_file(), f"falta web/{rel}")
        self.assertTrue((ROOT / "THIRD_PARTY_NOTICES.md").is_file(), "falta THIRD_PARTY_NOTICES.md")
        self.assertTrue((DATA / "ciudades.json.gz").is_file(), "falta web/public/data/ciudades.json.gz")
        self.assertFalse((DATA / "ciudades.json").exists(), "no debe quedar ciudades.json sin comprimir")
        self.assertEqual(list(DATA.rglob("*.json")), [], "no deben quedar JSON sin comprimir")
        for localidad, cortes in CORTES_ESPERADOS.items():
            for rel in [
                f"{localidad}/meta.json.gz", f"{localidad}/buscar.json.gz",
                f"{localidad}/cortes/{cortes[0]}.json.gz",
                f"{localidad}/cortes/{cortes[-1]}.json.gz",
                f"{localidad}/hillshade.json.gz",
                f"{localidad}/hillshade.webp", f"{localidad}/terreno.json.gz",
            ]:
                self.assertTrue((DATA / rel).is_file(), f"falta web/public/data/{rel}")
            self.assertEqual(
                sorted(
                    p.name.removesuffix(".json.gz")
                    for p in (DATA / localidad / "cortes").glob("*.json.gz")
                ),
                cortes,
            )
        self.assertFalse((DATA / "meta.json.gz").exists(), "meta.json.gz debe vivir por ciudad")
        self.assertFalse((DATA / "cortes").exists(), "cortes debe vivir por ciudad")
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

    def test_indice_y_meta_baja_california(self):
        self.assertEqual(cargar_ciudades(), CIUDADES_ESPERADAS)
        meta = cargar_meta("MEXICALI")
        self.assertEqual(meta["ciudad"], "Mexicali")
        self.assertEqual(meta["aliases"], ["baja-california"])
        self.assertEqual(meta["localidad"], "MEXICALI")
        self.assertEqual(meta["crs_origen"], "EPSG:32611")
        self.assertEqual([c["corte"] for c in meta["cortes"]], CORTES_MEXICALI)
        self.assertEqual([c["anio"] for c in meta["cortes"]], ANIOS_MEXICALI)
        self.assertEqual([c["titulo"] for c in meta["cortes"]], ["Pueblo de Mexicali"] * 6)
        (lat_min, lon_min), (lat_max, lon_max) = meta["bounds"]
        self.assertTrue(32.5 < lat_min < lat_max < 32.8)
        self.assertTrue(-115.7 < lon_min < lon_max < -115.2)
        capas = {c["layer"]: c for c in meta["capas"]}
        self.assertEqual(capas["012"]["nombre"], "Manzana")
        self.assertEqual(len(capas), 39)
        s01 = meta["cortes"][0]["stats"]["012"]
        s06 = meta["cortes"][5]["stats"]["012"]
        self.assertEqual((s01["n_pol"], s01["area_ha"]), (39, 51.1))
        self.assertEqual((s06["n_pol"], s06["area_ha"]), (6634, 4904.4))
        self.assertGreater(s06["n_pol"], s01["n_pol"])

    def test_meta_ciudades_nuevas(self):
        self.assertEqual(cargar_ciudades(), CIUDADES_ESPERADAS)
        for localidad, esperado in CIUDADES_NUEVAS.items():
            meta = cargar_meta(localidad)
            self.assertEqual(meta["ciudad"], esperado["ciudad"])
            self.assertEqual(meta.get("aliases"), esperado.get("aliases"))
            self.assertEqual(meta["localidad"], localidad)
            self.assertEqual(meta["crs_origen"], esperado["crs"])
            self.assertEqual([c["corte"] for c in meta["cortes"]], CORTES_ESPERADOS[localidad])
            self.assertEqual([c["anio"] for c in meta["cortes"]], esperado["anios"])
            self.assertEqual([c["titulo"] for c in meta["cortes"]], esperado["titulos"])
            (lat_min, lon_min), (lat_max, lon_max) = meta["bounds"]
            (lat_a, lat_b), (lon_a, lon_b) = esperado["bounds"]
            self.assertTrue(lat_a < lat_min < lat_max < lat_b, localidad)
            self.assertTrue(lon_a < lon_min < lon_max < lon_b, localidad)
            capas = {c["layer"]: c for c in meta["capas"]}
            self.assertEqual(capas["012"]["nombre"], "Manzana")
            self.assertEqual(len(capas), esperado["capas"])
            s_ini = meta["cortes"][0]["stats"]["012"]
            s_fin = meta["cortes"][-1]["stats"]["012"]
            self.assertEqual((s_ini["n_pol"], s_ini["area_ha"]), esperado["stats_012"][0])
            self.assertEqual((s_fin["n_pol"], s_fin["area_ha"]), esperado["stats_012"][1])
            self.assertGreater(s_fin["n_pol"], s_ini["n_pol"])

    def test_coordenadas_wgs84_y_bounds(self):
        rangos = {
            "AGUASCA": ((21.5, 22.3), (-103.5, -102.0)),
            "MEXICALI": ((32.3, 32.9), (-115.9, -115.1)),
            "LAPAZ": ((23.9, 24.3), (-110.6, -110.1)),
            "CAMPECHE": ((19.6, 20.1), (-90.8, -90.3)),
            "SALTILLO": ((25.1, 25.7), (-101.3, -100.6)),
            "HERMOSIL": ((28.8, 29.3), (-111.3, -110.7)),
            "CDMX": ((19.1, 19.65), (-99.4, -98.9)),
            "GUADALA": ((20.5, 20.8), (-103.5, -103.2)),
            "MONTERRE": ((25.4, 25.9), (-100.5, -100.1)),
        }
        for localidad, ((lat_a, lat_b), (lon_a, lon_b)) in rangos.items():
            meta = cargar_meta(localidad)
            (lat_min, lon_min), (lat_max, lon_max) = meta["bounds"]
            for corte_meta in meta["cortes"]:
                corte = corte_meta["corte"]
                fc = cargar_corte(corte, localidad)
                self.assertEqual(fc["type"], "FeatureCollection")

                def revisar(lon, lat):
                    self.assertTrue(lon_a < lon < lon_b, f"lon rara en {localidad}/{corte}: {lon}")
                    self.assertTrue(lat_a < lat < lat_b, f"lat rara en {localidad}/{corte}: {lat}")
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
        self.assertIn('output: standalone ? "standalone" : "export"', config)
        self.assertIn("NEXT_PUBLIC_BASE_PATH", config)
        mapa = (WEB / "components" / "Mapa3D.tsx").read_text(encoding="utf-8")
        self.assertIn("tile.openstreetmap.org", mapa)
        self.assertIn("setWorkerUrl", mapa)
        self.assertIn("CapaManzanas3D", mapa)
        panel = (WEB / "components" / "PanelCortes.tsx").read_text(encoding="utf-8")
        for ident in (
            'id="selector-ciudad"', 'id="btn-copiar-enlace"',
            'id="chk-relieve"', 'id="chk-mapa-base"', 'id="btn-3d"',
            'id="slider-exageracion"', 'id="slider-relieve"', 'id="btn-play"',
            "BuscadorHistorico", "DialogoFuentes",
        ):
            self.assertIn(ident, panel)
        pagina = (WEB / "app" / "page.tsx").read_text(encoding="utf-8")
        self.assertIn("ciudadDesdeUrl", pagina)
        self.assertIn("urlConCiudad", pagina)
        self.assertNotIn('id="capas"', panel)
        self.assertNotIn("capas-seccion", panel)
        panel_capas = (WEB / "components" / "PanelCapas.tsx").read_text(encoding="utf-8")
        for ident in (
            'id="btn-capas"', 'id="panel-capas"', 'id="capas"', 'id="capas-total"',
            "data-layer={capa.layer}", "capa-${capa.layer}",
        ):
            self.assertIn(ident, panel_capas)
        self.assertTrue((WEB / "app" / "manifest.ts").is_file())
        self.assertTrue((WEB / "components" / "FichaEdificio.tsx").is_file())
        self.assertIn("cargarBusqueda", (WEB / "app" / "page.tsx").read_text(encoding="utf-8"))
        self.assertIn("construirTerreno", mapa)
        self.assertIn("construirEdificiosSimulados", mapa)
        self.assertIn("construirCapasVectoriales", mapa)
        self.assertIn("construirEtiquetas", mapa)
        self.assertIn("simulación ilustrativa", panel)
        self.assertIn("etiquetas-mapa", mapa)
        self.assertIn("setCapasVectoriales", (WEB / "lib" / "capa3d.ts").read_text(encoding="utf-8"))
        self.assertNotIn("chk-actualidad", panel)
        self.assertNotIn("chk-satelite", panel)
        self.assertTrue((WEB / "public" / "maplibre-gl-worker.js").is_file())

    def test_busqueda_historica(self):
        for localidad in CORTES_ESPERADOS:
            meta = cargar_meta(localidad)
            (lat_min, lon_min), (lat_max, lon_max) = meta["bounds"]
            cortes_meta = {c["corte"]: c for c in meta["cortes"]}
            entradas = cargar_busqueda(localidad)
            self.assertIsInstance(entradas, list)
            self.assertGreater(len(entradas), 0, localidad)
            vistos = set()
            for entrada in entradas:
                self.assertEqual(len(entrada), 7, localidad)
                nombre, corte, anio, layer, lon, lat, prioridad = entrada
                self.assertIsInstance(nombre, str)
                self.assertTrue(nombre.strip(), localidad)
                self.assertEqual(nombre, " ".join(nombre.split()), localidad)
                self.assertIn(corte, cortes_meta, f"{localidad}/{corte}")
                self.assertEqual(anio, cortes_meta[corte]["anio"])
                capas = {c["layer"] for c in cortes_meta[corte]["capas"]}
                self.assertIn(layer, capas, f"{localidad}/{corte}/{layer}")
                self.assertTrue(lon_min - 0.001 <= lon <= lon_max + 0.001)
                self.assertTrue(lat_min - 0.001 <= lat <= lat_max + 0.001)
                self.assertIsInstance(prioridad, (int, float))
                clave = (nombre.casefold(), corte, layer)
                self.assertNotIn(clave, vistos, f"duplicado en {localidad}: {clave}")
                vistos.add(clave)
            if localidad == "AGUASCA":
                self.assertTrue(
                    any(
                        e[0] == "BARRIO DEL ENCINO" and e[2] == "1993" and e[3] == "503"
                        for e in entradas
                    )
                )

    def test_sin_bloques_texto(self):
        totales_esperados = {
            "AGUASCA": (16222, 3243),
            "MEXICALI": (22756, 3959),
            "LAPAZ": (18733, 1726),
            "CAMPECHE": (8457, 1586),
            "SALTILLO": (32456, 3669),
            "HERMOSIL": (27257, 2925),
            "CDMX": (188672, 33853),
            "GUADALA": (53242, 6867),
            "MONTERRE": (81908, 8128),
        }
        for localidad, cortes in CORTES_ESPERADOS.items():
            meta = cargar_meta(localidad)
            total = 0
            for corte in cortes:
                fc = cargar_corte(corte, localidad)
                total += len(fc["features"])
                for f in fc["features"]:
                    self.assertNotEqual(
                        f["properties"].get("tabla"),
                        "B",
                        f"quedó un rasgo bloques_texto en {localidad}/{corte}",
                    )
                por_layer = {}
                for f in fc["features"]:
                    layer = f["properties"]["layer"]
                    tipo = f["geometry"]["type"]
                    fam = "Polygon" if tipo.startswith("Polygon") else ("Line" if "Line" in tipo else "Point")
                    st = por_layer.setdefault(layer, {"n": 0, "n_pol": 0, "n_line": 0, "n_point": 0})
                    st["n"] += 1
                    st[{"Polygon": "n_pol", "Line": "n_line", "Point": "n_point"}[fam]] += 1
                for layer, st in por_layer.items():
                    stats = meta["cortes"][cortes.index(corte)]["stats"].get(layer)
                    self.assertIsNotNone(stats, f"falta stat {localidad}/{corte}/{layer}")
                    for campo in ("n", "n_pol", "n_line", "n_point"):
                        self.assertEqual(st[campo], stats[campo], f"{campo} {localidad}/{corte}/{layer}")
            entradas = cargar_busqueda(localidad)
            self.assertEqual((total, len(entradas)), totales_esperados[localidad], localidad)

    def test_cdmx_datos_reparados_y_simbolos(self):
        meta = cargar_meta("CDMX")
        self.assertEqual(meta["ciudad"], "Ciudad de México")
        self.assertEqual(meta["localidad"], "CDMX")
        self.assertEqual(meta["slug"], "cdmx")
        self.assertEqual(meta["crs_origen"], "EPSG:32614")
        self.assertEqual([c["corte"] for c in meta["cortes"]], CORTES_ESPERADOS["CDMX"])
        self.assertEqual([c["anio"] for c in meta["cortes"]], CDMX_ANIOS)
        self.assertEqual([c["titulo"] for c in meta["cortes"]], CDMX_TITULOS)
        self.assertEqual(len(meta["capas"]), 136)
        self.assertEqual(
            [len(c["capas"]) for c in meta["cortes"]], CDMX_CAPAS_POR_CORTE
        )
        self.assertEqual(
            meta["cortes"][12]["titulo"], "La Ciudad de México"
        )
        capas = {c["layer"]: c for c in meta["capas"]}
        self.assertEqual(capas["101"]["nombre"], "Río")
        self.assertEqual(capas["20H"]["nombre"], "Callejón")
        self.assertEqual(capas["210"]["nombre"], "Vía de ferrocarril")
        self.assertEqual(capas["125"]["color"], "15")
        capas_125 = {
            corte["corte"]: {c["layer"]: c["color"] for c in corte["capas"]}.get("125")
            for corte in meta["cortes"]
        }
        self.assertEqual(capas_125["12"], "7")
        self.assertEqual(capas_125["13"], "15")
        self.assertNotIn("Ð", json.dumps(cargar_meta("CDMX"), ensure_ascii=False))
        for localidad in ("CDMX",):
            for ruta in (DATA / localidad).rglob("*.json.gz"):
                texto = gzip.decompress(ruta.read_bytes()).decode("utf-8")
                for char in "ÐÝ¾▄³ßÚ":
                    self.assertNotIn(char, texto, f"carácter heredado en {ruta.name}")
        for corte in ("01", "09", "13"):
            fc = cargar_corte(corte, "CDMX")
            self.assertFalse(
                any(
                    f["properties"]["layer"] == "012"
                    and f["geometry"]["type"] == "Point"
                    for f in fc["features"]
                )
            )

    def test_monterrey_colores_y_texto_reparados(self):
        meta = cargar_meta("MONTERRE")
        legados = {"221", "226", "241", "249", "250", "251", "253"}
        for corte_meta in meta["cortes"]:
            colores = {c["color"] for c in corte_meta["capas"]}
            self.assertFalse(colores & legados, corte_meta["corte"])
        capas_07 = {c["layer"]: c["color"] for c in meta["cortes"][6]["capas"]}
        self.assertEqual(capas_07["100"], "5")
        self.assertEqual(capas_07["200"], "7")
        self.assertEqual(capas_07["3A0"], "3")
        self.assertEqual(capas_07["210"], "35")
        for ruta in (DATA / "MONTERRE").rglob("*.json.gz"):
            texto = gzip.decompress(ruta.read_bytes()).decode("utf-8")
            self.assertNotIn("■", texto, f"carácter heredado en {ruta.name}")

    def test_peso_sitio(self):
        for localidad in CORTES_ESPERADOS:
            peso = sum(p.stat().st_size for p in (DATA / localidad).rglob("*") if p.is_file())
            self.assertLess(peso, 12 * 1024 * 1024, f"{localidad} pesa {peso / 1048576:.2f} MB")
        total = sum(p.stat().st_size for p in (WEB / "public").rglob("*") if p.is_file())
        self.assertLess(total, 32 * 1024 * 1024, f"web/public pesa {total / 1048576:.2f} MB")

    def test_etiquetas_y_angulo_en_grados(self):
        fc01 = self.cortes["01"]
        etiquetas = {(f["properties"].get("tabla"), f["properties"].get("etiqueta")): f["properties"]
                     for f in fc01["features"] if "etiqueta" in f["properties"]}
        self.assertIn(("T", "A ZACATECAS"), etiquetas)
        self.assertEqual(etiquetas[("T", "A ZACATECAS")]["angulo"], 62.2)
        self.assertIn(("R", "TRIANA"), etiquetas)
        self.assertFalse(any(tabla == "B" for tabla, _ in etiquetas))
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
        self.assertIn("MEXICALI", build_data.CIUDADES)
        for localidad, nombre in [
            ("LAPAZ", "La Paz"),
            ("CAMPECHE", "Campeche"),
            ("SALTILLO", "Saltillo"),
            ("HERMOSIL", "Hermosillo"),
            ("CDMX", "Ciudad de México"),
            ("GUADALA", "Guadalajara"),
            ("MONTERRE", "Monterrey"),
        ]:
            self.assertIn(localidad, build_data.CIUDADES)
            self.assertEqual(build_data.CIUDADES[localidad]["nombre"], nombre)
        self.assertEqual(build_data.CIUDADES["MEXICALI"]["nombre"], "Mexicali")
        self.assertEqual(build_data.CIUDADES["MEXICALI"]["aliases"], ("baja-california",))
        self.assertEqual(build_data.CIUDADES["CDMX"]["fuente"], "Distrito")
        self.assertEqual(build_data.CIUDADES["CDMX"]["slug"], "cdmx")
        url, filename = build_context.tile_dem(self.meta["bounds"], 0.05)
        self.assertEqual(filename, "copernicus_N21_W103.tif")
        self.assertIn("Copernicus_DSM_COG_10_N21_00_W103_00_DEM", url)
        url_mx, filename_mx = build_context.tile_dem(cargar_meta("MEXICALI")["bounds"], 0.05)
        self.assertEqual(filename_mx, "copernicus_N32_W116.tif")
        self.assertIn("Copernicus_DSM_COG_10_N32_00_W116_00_DEM", url_mx)
        url_lp, filename_lp = build_context.tile_dem(cargar_meta("LAPAZ")["bounds"], 0.05)
        self.assertEqual(filename_lp, "copernicus_N24_W111.tif")
        self.assertIn("Copernicus_DSM_COG_10_N24_00_W111_00_DEM", url_lp)
        url_cp, filename_cp = build_context.tile_dem(cargar_meta("CAMPECHE")["bounds"], 0.05)
        self.assertEqual(filename_cp, "copernicus_N19_W091.tif")
        self.assertIn("Copernicus_DSM_COG_10_N19_00_W091_00_DEM", url_cp)
        tiles_saltillo = build_context.tiles_dem(cargar_meta("SALTILLO")["bounds"], 0.05)
        self.assertEqual(
            [nombre for _, nombre in tiles_saltillo],
            ["copernicus_N25_W102.tif", "copernicus_N25_W101.tif"],
        )
        tiles_hermosillo = build_context.tiles_dem(cargar_meta("HERMOSIL")["bounds"], 0.05)
        self.assertEqual(
            [nombre for _, nombre in tiles_hermosillo],
            [
                "copernicus_N28_W112.tif", "copernicus_N28_W111.tif",
                "copernicus_N29_W112.tif", "copernicus_N29_W111.tif",
            ],
        )
        with self.assertRaises(SystemExit):
            build_context.tile_dem(cargar_meta("HERMOSIL")["bounds"], 0.05)
        tiles_cdmx = build_context.tiles_dem(cargar_meta("CDMX")["bounds"], 0.05)
        self.assertEqual(
            [nombre for _, nombre in tiles_cdmx],
            ["copernicus_N19_W100.tif", "copernicus_N19_W099.tif"],
        )
        with self.assertRaises(SystemExit):
            build_context.tile_dem(cargar_meta("CDMX")["bounds"], 0.05)
        url_gd, filename_gd = build_context.tile_dem(cargar_meta("GUADALA")["bounds"], 0.05)
        self.assertEqual(filename_gd, "copernicus_N20_W104.tif")
        self.assertIn("Copernicus_DSM_COG_10_N20_00_W104_00_DEM", url_gd)
        url_mt, filename_mt = build_context.tile_dem(cargar_meta("MONTERRE")["bounds"], 0.05)
        self.assertEqual(filename_mt, "copernicus_N25_W101.tif")
        self.assertIn("Copernicus_DSM_COG_10_N25_00_W101_00_DEM", url_mt)
        with self.assertRaises(SystemExit):
            build_context.tile_dem([[10.1, -102.1], [10.2, -102.0]], 0.05)

    def test_fondo_relieve(self):
        for localidad in CORTES_ESPERADOS:
            carpeta = DATA / localidad
            meta = cargar_meta(localidad)
            hill = cargar_hillshade(localidad)
            (mlat0, mlon0), (mlat1, mlon1) = meta["bounds"]
            (lat_min, lon_min), (lat_max, lon_max) = hill["bounds"]
            self.assertTrue(mlat0 - 0.051 <= lat_min < mlat0, localidad)
            self.assertTrue(mlat1 < lat_max <= mlat1 + 0.051, localidad)
            self.assertTrue(mlon0 - 0.051 <= lon_min < mlon0, localidad)
            self.assertTrue(mlon1 < lon_max <= mlon1 + 0.051, localidad)
            variantes = {v["factor"]: v["url"] for v in hill["variantes"]}
            self.assertEqual(sorted(variantes), [0, 0.5, 1, 1.5, 2])
            self.assertIsNone(variantes[0])
            self.assertEqual(variantes[1], "hillshade.webp")
            for factor in (0.5, 1, 1.5, 2):
                url = variantes[factor]
                self.assertTrue(url, f"falta url para factor {factor} en {localidad}")
                self.assertGreater(
                    (carpeta / url).stat().st_size, 50_000,
                    f"imagen muy chica: {localidad}/{url}",
                )

    def test_terreno_3d(self):
        for localidad in CORTES_ESPERADOS:
            hill = cargar_hillshade(localidad)
            ter = cargar_terreno(localidad)
            self.assertEqual(ter["ancho"], 257)
            self.assertEqual(ter["alto"], 257)
            self.assertEqual(len(ter["elevaciones"]), 257 * 257)
            self.assertEqual(ter["bounds"], hill["bounds"])
            self.assertTrue(all(isinstance(v, int) for v in ter["elevaciones"]))
            self.assertEqual(ter["elevacionMin"], min(ter["elevaciones"]))
            self.assertEqual(ter["elevacionMax"], max(ter["elevaciones"]))
            self.assertTrue(ter["elevacionMin"] < ter["elevacionMax"], localidad)
            bajo, alto = ELEVACIONES_ESPERADAS[localidad]
            self.assertTrue(
                bajo < ter["elevacionMin"] < ter["elevacionMax"] < alto,
                f"elevaciones fuera de rango en {localidad}",
            )
            self.assertTrue(ter["elevacionMin"] <= ter["elevacionBase"] <= ter["elevacionMax"])
            base_idx = (ter["alto"] // 2) * ter["ancho"] + ter["ancho"] // 2
            self.assertEqual(ter["elevacionBase"], ter["elevaciones"][base_idx])

    def test_simbolo_y_titulos_fuera_del_mapa(self):
        for localidad in CORTES_ESPERADOS:
            meta = self.meta if localidad == "AGUASCA" else cargar_meta(localidad)
            for corte_meta in meta["cortes"]:
                fc = (
                    self.cortes[corte_meta["corte"]]
                    if localidad == "AGUASCA"
                    else cargar_corte(corte_meta["corte"], localidad)
                )
                for f in fc["features"]:
                    self.assertFalse(
                        f["properties"]["layer"] == "012" and f["geometry"]["type"] == "Point",
                        f"quedó un texto de título en {localidad} corte {corte_meta['corte']}",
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
        con.execute("LOAD spatial; SET geometry_always_xy = true;")
        for localidad in CORTES_ESPERADOS:
            meta = self.meta if localidad == "AGUASCA" else cargar_meta(localidad)
            cfg = build_data.CIUDADES[localidad]
            fuente = cfg.get("fuente", localidad)
            for corte_meta in meta["cortes"]:
                corte = corte_meta["corte"]
                d = (FUENTE_RAIZ / fuente / corte / "parquet").as_posix()
                fc = (
                    self.cortes[corte]
                    if localidad == "AGUASCA"
                    else cargar_corte(corte, localidad)
                )

                # capas: nombres y colores normalizados, activo igual a la fuente
                capas_src = {
                    r[0]: {
                        "nombre": build_data.reparar_texto(r[1]),
                        "color": build_data.normalizar_color(r[2]),
                        "activo": bool(r[3]),
                    }
                    for r in con.execute(
                        "SELECT layer, nombre, color, activo FROM read_parquet(?)",
                        [f"{d}/capas.parquet"],
                    ).fetchall()
                }
                capas_gen = {
                    c["layer"]: {"nombre": c["nombre"], "color": c["color"], "activo": c["activo"]}
                    for c in corte_meta["capas"]
                }
                self.assertEqual(capas_gen, capas_src, f"capas distintas en {localidad}/{corte}")

                # años desde capas.corte_txt
                anio_src = con.execute(
                    "SELECT DISTINCT corte_txt FROM read_parquet(?)", [f"{d}/capas.parquet"]
                ).fetchone()[0]
                self.assertEqual(corte_meta["anio"], str(anio_src))

                esperado = {}

                def sumar(layer, fam, n=1):
                    k = (layer, fam)
                    esperado[k] = esperado.get(k, 0) + n

                excluidos_simbolo = 0
                excluidos_titulo = 0
                for layer, n in con.execute(
                    "SELECT layer, count(*) FROM read_parquet(?) GROUP BY 1",
                    [f"{d}/poligonos.parquet"],
                ).fetchall():
                    if str(layer) not in capas_src:
                        continue
                    sumar(layer, "Polygon", n)
                for tabla in ("polilineas", "lineas", "arcos"):
                    ruta = FUENTE_RAIZ / fuente / corte / "parquet" / f"{tabla}.parquet"
                    if not ruta.is_file():
                        continue
                    if tabla in ("polilineas", "lineas"):
                        npoints = "n_vertices" if tabla == "polilineas" else "ST_NPoints(geometry)"
                        filas = con.execute(
                            f"""SELECT layer, {npoints}, ST_XMin(geometry), ST_YMin(geometry),
                                       ST_XMax(geometry), ST_YMax(geometry)
                                FROM read_parquet(?)""",
                            [ruta.as_posix()],
                        ).fetchall()
                        for layer, nv, x0, y0, x1, y1 in filas:
                            if str(layer) not in capas_src:
                                continue
                            if build_data.es_simbolo_polilinea(
                                layer, nv, x0, y0, x1, y1, cfg, corte
                            ):
                                excluidos_simbolo += 1
                                continue
                            sumar(layer, "Line")
                    else:
                        filas = con.execute(
                            "SELECT layer, cuadro_x, cuadro_y FROM read_parquet(?)",
                            [ruta.as_posix()],
                        ).fetchall()
                        for layer, cx, cy in filas:
                            if str(layer) not in capas_src:
                                continue
                            if build_data.es_simbolo_arco(layer, cx, cy, cfg, corte):
                                excluidos_simbolo += 1
                                continue
                            sumar(layer, "Line")
                for tabla in ("rasgos", "textos"):
                    ruta = FUENTE_RAIZ / fuente / corte / "parquet" / f"{tabla}.parquet"
                    if not ruta.is_file():
                        continue
                    if tabla == "textos":
                        filas = con.execute(
                            "SELECT layer, count(*) FROM read_parquet(?) GROUP BY 1", [ruta.as_posix()]
                        ).fetchall()
                        for layer, n in filas:
                            if str(layer) not in capas_src:
                                continue
                            if layer == "012":
                                excluidos_titulo += n
                                continue
                            sumar(layer, "Point", n)
                    else:
                        for layer, n in con.execute(
                            "SELECT layer, count(*) FROM read_parquet(?) GROUP BY 1", [ruta.as_posix()]
                        ).fetchall():
                            if str(layer) not in capas_src:
                                continue
                            sumar(layer, "Point", n)

                if localidad == "MEXICALI":
                    simbolo_esperado = 0
                elif localidad == "LAPAZ":
                    simbolo_esperado = 0 if corte == "04" else 15
                elif localidad == "CDMX":
                    simbolo_esperado = {
                        **{f"{i:02d}": 15 for i in range(1, 11)},
                        "11": 14,
                        "12": 0,
                        "13": 0,
                    }[corte]
                elif localidad == "GUADALA":
                    simbolo_esperado = 15
                elif localidad == "MONTERRE":
                    simbolo_esperado = 14 if corte == "07" else 28
                else:
                    simbolo_esperado = 15
                titulo_esperado = {
                    "AGUASCA": lambda c: 3 if c == "02" else 2,
                    "MEXICALI": lambda c: 2,
                    "LAPAZ": lambda c: 2,
                    "CAMPECHE": lambda c: 1,
                    "SALTILLO": lambda c: 1,
                    "HERMOSIL": lambda c: 2 if c in ("01", "08") else 1,
                    "CDMX": lambda c: {
                        "01": 3, "02": 2, "03": 4, "04": 4, "05": 4, "06": 4
                    }.get(c, 2),
                    "GUADALA": lambda c: 1,
                    "MONTERRE": lambda c: 1,
                }[localidad](corte)
                self.assertEqual(
                    excluidos_simbolo, simbolo_esperado,
                    f"símbolo decorativo en {localidad}/{corte}",
                )
                self.assertEqual(
                    excluidos_titulo, titulo_esperado,
                    f"textos de título en {localidad}/{corte}",
                )

                generado = {}
                for f in fc["features"]:
                    layer = f["properties"]["layer"]
                    tipo = f["geometry"]["type"]
                    fam = "Polygon" if tipo.startswith("Polygon") else ("Line" if "Line" in tipo else "Point")
                    generado[(layer, fam)] = generado.get((layer, fam), 0) + 1
                    self.assertIn(layer, capas_src, f"layer {layer} no está en capas de {localidad}/{corte}")

                self.assertEqual(generado, esperado, f"conteos distintos en {localidad}/{corte}")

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
                    self.assertEqual(st["n_pol"], n_pol, f"n_pol {layer} {localidad}/{corte}")
                    self.assertEqual(st["n_line"], n_line, f"n_line {layer} {localidad}/{corte}")
                    self.assertEqual(st["n_point"], n_point, f"n_point {layer} {localidad}/{corte}")
                    self.assertEqual(st["n"], n_pol + n_line + n_point)
                    self.assertAlmostEqual(st["area_ha"], round(areas_src.get(layer, 0.0), 1), places=1)

                self.assertEqual(corte_meta["stats"]["012"]["area_ha"], round(areas_src["012"], 1))


if __name__ == "__main__":
    unittest.main()
