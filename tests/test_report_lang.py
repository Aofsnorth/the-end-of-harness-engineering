"""Language selection defaults to English and keeps Indonesian templates available."""
import argparse
from contextlib import redirect_stderr
from io import StringIO
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import report_v8
from report_lang import DEFAULT_LANG, LANGUAGES, add_argument, template


class LanguageTests(unittest.TestCase):
    def test_default_language_is_english(self):
        self.assertEqual(DEFAULT_LANG, "en")
        self.assertEqual(LANGUAGES, ("en", "id"))
        parser = argparse.ArgumentParser()
        add_argument(parser)
        self.assertEqual(parser.parse_args([]).lang, "en")
        self.assertEqual(parser.parse_args(["--lang", "id"]).lang, "id")
        with redirect_stderr(StringIO()), self.assertRaises(SystemExit):
            parser.parse_args(["--lang", "fr"])

    def test_templates_have_matching_language_front_matter(self):
        for name in ("v9", "v8-gpu", "dory", "v7", "capstone"):
            with self.subTest(name=name):
                english = template(ROOT, name)
                indonesian = template(ROOT, name, "id")
                self.assertEqual(english, ROOT / "reports" / f"{name}.qmd")
                self.assertEqual(indonesian, ROOT / "reports" / f"{name}.id.qmd")
                self.assertTrue(english.is_file() and indonesian.is_file())
                self.assertIn("\nlang: en\n", english.read_text(encoding="utf8"))
                self.assertIn("\nlang: id\n", indonesian.read_text(encoding="utf8"))
        with self.assertRaises(ValueError):
            template(ROOT, "v9", "fr")

    def test_v8_header_switches_language(self):
        self.assertIn("lang: en", report_v8.header())
        self.assertIn("How to read", report_v8.header())
        self.assertIn("lang: id", report_v8.header("id"))
        self.assertIn("Cara membaca", report_v8.header("id"))
        self.assertEqual(report_v8.names()["direct"], "Direct")
        self.assertEqual(report_v8.names("id")["direct"], "Langsung")


if __name__ == "__main__":
    unittest.main()
