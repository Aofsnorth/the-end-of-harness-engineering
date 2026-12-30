"""Synthetic files exercise acquisition and integrity checks without calling a model."""
from hashlib import sha256
from contextlib import redirect_stdout
from io import BytesIO, StringIO
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from zipfile import BadZipFile, ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import fetch_data as data


class ArchivedInputs(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.index = self.root / data.MANIFEST
        self.index.parent.mkdir()
        self.log = "data/raw/sample.jsonl"
        self.payload = b'{"sample":true}\n'
        self.sidecar = sha256(self.payload).hexdigest().encode() + b"\n"
        self.inventory = {
            "revision": "a" * 64, "source": "https://github.com/" + data.REPOSITORY,
            "files": {name: {"bytes": len(body), "sha256": sha256(body).hexdigest()}
                      for name, body in [(self.log, self.payload), (self.log + ".sha256", self.sidecar)]}
        }
        self.index.write_text(json.dumps(self.inventory), encoding="utf8")

    def archive(self, checksum=None):
        blob = BytesIO()
        prefix = data.REPOSITORY.split("/")[1] + "-" + self.inventory["revision"] + "/"
        with ZipFile(blob, "w") as z:
            z.writestr(prefix + self.log, self.payload)
            z.writestr(prefix + self.log + ".sha256", checksum or self.sidecar)
            z.writestr(prefix + "../untrusted", b"outside")
        blob.seek(0)
        return blob

    def test_verified_readonly_and_reused_without_network(self):
        with redirect_stdout(StringIO()), patch.object(data, "urlopen", return_value=self.archive()) as request:
            names = data.fetch(self.root)
            self.assertEqual(data.fetch(self.root, offline=True), names)
            self.assertEqual(names, data.verified_inputs(self.root))
            self.assertEqual(names, tuple(self.inventory["files"]))
            request.assert_called_once()
            self.assertTrue(request.call_args.args[0].endswith(self.inventory["revision"]))
        self.assertFalse((self.root / "untrusted").exists())
        for name in names:
            self.assertEqual((self.root / name).stat().st_mode & 0o222, 0)

    def test_changed_file_is_never_repaired_in_place(self):
        stored = self.root / self.log
        stored.parent.mkdir(parents=True)
        stored.write_bytes(b"x" * len(self.payload))
        with patch.object(data, "urlopen") as request:
            with self.assertRaisesRegex(ValueError, "Checksum mismatch"):
                data.fetch(self.root)
            request.assert_not_called()
        self.assertEqual(stored.read_bytes(), b"x" * len(self.payload))

    def test_bad_archive_publishes_no_files(self):
        with redirect_stdout(StringIO()), patch.object(data, "urlopen", return_value=self.archive(b"x" * 65)):
            with self.assertRaisesRegex(ValueError, "Archive checksum"):
                data.fetch(self.root)
        self.assertFalse((self.root / self.log).exists())

    def test_truncated_download_publishes_nothing(self):
        broken = BytesIO(self.archive().read(48))
        with redirect_stdout(StringIO()), patch.object(data, "urlopen", return_value=broken):
            with self.assertRaises(BadZipFile):
                data.fetch(self.root)
        self.assertFalse((self.root / self.log).exists())

    def test_missing_offline_never_reaches_network(self):
        with patch.object(data, "urlopen") as request:
            with self.assertRaises(FileNotFoundError):
                data.fetch(self.root, offline=True)
            with self.assertRaises(FileNotFoundError):
                data.verified_inputs(self.root)
            request.assert_not_called()

    def test_altered_manifest_path_and_unpaired_sidecar_rejected(self):
        for name in ("../extra", "data/raw/extra.jsonl"):
            records = self.inventory["files"]
            records[name] = records.pop(self.log)
            self.index.write_text(json.dumps(self.inventory), encoding="utf8")
            with self.assertRaises(ValueError):
                data.manifest(self.root)
            records[self.log] = records.pop(name)

    def test_existing_hardlink_cannot_change_permissions_on_another_file(self):
        stored = self.root / self.log
        stored.parent.mkdir(parents=True)
        external = self.root / "external"
        external.write_bytes(self.payload)
        stored.hardlink_to(external)
        with self.assertRaisesRegex(ValueError, "regular file"):
            data.fetch(self.root, offline=True)
        self.assertTrue(external.stat().st_mode & 0o200)

    def test_rejects_redirected_parent_before_reading(self):
        with patch.object(Path, "is_symlink", lambda p: p == self.root / "data"):
            with self.assertRaisesRegex(ValueError, "linked path"):
                data.fetch(self.root, offline=True)
