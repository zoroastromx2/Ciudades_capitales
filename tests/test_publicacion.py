import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from publicacion import crear_staging, publicar_directorio  # noqa: E402


class TestPublicacion(unittest.TestCase):
    def test_publica_directorio_completo_al_final(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            out = base / "public" / "data"
            out.mkdir(parents=True)
            (out / "conservar.txt").write_text("viejo", encoding="utf-8")
            (out / "sobrante.txt").write_text("viejo", encoding="utf-8")

            staging = crear_staging(out)
            self.assertEqual(staging.parent, base)
            (staging / "conservar.txt").write_text("nuevo", encoding="utf-8")
            (staging / "sobrante.txt").unlink()
            (staging / "nuevo.txt").write_text("nuevo", encoding="utf-8")
            publicar_directorio(staging, out)

            self.assertEqual(sorted(p.name for p in out.iterdir()), ["conservar.txt", "nuevo.txt"])
            self.assertEqual((out / "conservar.txt").read_text(encoding="utf-8"), "nuevo")
            self.assertFalse(staging.exists())
            self.assertEqual(list(base.glob(".data-old-*")), [])

    def test_publica_ciudad_anidada_sin_staging_dentro_de_public(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            out = base / "public" / "data" / "AGUASCA"
            out.mkdir(parents=True)
            (out / "meta.json").write_text('{"localidad":"AGUASCA"}', encoding="utf-8")

            staging = crear_staging(out)
            self.assertEqual(staging.parent, base)
            self.assertFalse(str(staging).startswith(str(base / "public")))
            (staging / "terreno.json").write_text("{}", encoding="utf-8")
            publicar_directorio(staging, out)

            self.assertEqual(
                sorted(p.name for p in out.iterdir()),
                ["meta.json", "terreno.json"],
            )
            self.assertEqual(list((base / "public" / "data").glob(".*")), [])
            self.assertEqual(list(base.glob(".AGUASCA-old-*")), [])

    def test_recupera_backup_si_quedo_sin_directorio(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            out = base / "public" / "data" / "AGUASCA"
            backup = base / ".AGUASCA-old-999"
            backup.mkdir(parents=True)
            (backup / "meta.json").write_text('{"localidad":"AGUASCA"}', encoding="utf-8")

            staging = crear_staging(out)
            self.assertEqual(staging.parent, base)
            self.assertTrue((out / "meta.json").is_file())
            self.assertFalse(backup.exists())
            self.assertTrue((staging / "meta.json").is_file())

    def test_si_falla_el_reemplazo_conserva_el_directorio_anterior(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            out = base / "public" / "data"
            out.mkdir(parents=True)
            (out / "a.txt").write_text("viejo", encoding="utf-8")
            staging = crear_staging(out)
            inexistente = base / "no-existe"

            with self.assertRaises(FileNotFoundError):
                publicar_directorio(inexistente, out)

            self.assertEqual((out / "a.txt").read_text(encoding="utf-8"), "viejo")
            self.assertEqual(list(base.glob(".data-old-*")), [])
            self.assertTrue(staging.exists())


if __name__ == "__main__":
    unittest.main()
