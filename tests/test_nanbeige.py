"""Offline validation of the pinned exception for the Nanbeige architecture."""
from hashlib import sha256
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "live"))
from nanbeige_checkpoint import checked, checkpoint, model_class, pinned
from portable_runtime import validate_profile


class PinnedModelTest(unittest.TestCase):
    def test_generic_loader_still_rejects_code(self):
        profile = pinned()
        self.assertEqual(profile["quantization"]["type"], "nf4")
        self.assertEqual(len(profile["files"]), 12)
        with self.assertRaises(ValueError):
            validate_profile(profile)

    def test_modifying_code_digest_cannot_authorize_another_module(self):
        with TemporaryDirectory() as path:
            profile = pinned()
            profile["files"]["modeling_nanbeige.py"] = "0" * 64
            config = Path(path) / "nanbeige.json"
            config.write_text(json.dumps(profile, indent=2) + "\n", encoding="utf8")
            with self.assertRaisesRegex(ValueError, "profile"):
                pinned(config)
            with self.assertRaisesRegex(ValueError, "location"):
                model_class(Path(path))
            with self.assertRaisesRegex(ValueError, "regular"):
                checkpoint(models=Path(path))

    def test_bad_content_rejected_before_import(self):
        with TemporaryDirectory() as path:
            file = Path(path) / "modeling_nanbeige.py"
            file.write_bytes(b"# fixture")
            checked(file, sha256(file.read_bytes()).hexdigest())
            with self.assertRaisesRegex(ValueError, "Digest"):
                checked(file, pinned()["files"][file.name])


if __name__ == "__main__":
    unittest.main()
