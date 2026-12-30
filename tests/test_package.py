"""Verify the software version in the publication bundle independently of strategy IDs."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from package import release_version


class ReleaseVersions(unittest.TestCase):
    def test_version_follows_project_and_refuses_conflicting_metadata(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "package.json").write_text('{"version":"1.23.4"}', encoding="utf8")
            (root / "pixi.toml").write_text('[workspace]\nversion="1.23.4"', encoding="utf8")
            citation = root / "CITATION.cff"
            citation.write_text('version: "1.23.4"', encoding="utf8")
            self.assertEqual(release_version(root), "1.23.4")
            citation.write_text('version: "1.23.3"', encoding="utf8")
            with self.assertRaisesRegex(ValueError, "Inconsistent"):
                release_version(root)
