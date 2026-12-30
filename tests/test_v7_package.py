"""Contract tests for edition-aware research bundles, entirely in temporary folders."""
from contextlib import contextmanager, redirect_stdout
from hashlib import sha256
from io import StringIO
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import package


@contextmanager
def archive_project(*extra):
    """A tiny inventory for testing assembly, independent of Git or a live study."""
    with TemporaryDirectory() as temp:
        root = Path(temp)
        names = ["reports/capstone.qmd", "reports/v7.qmd", "report/v7.lua",
                 "data/v7/smoke.json", "docs/prompts/v7/format.md", *extra]
        for name in names:
            path = root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text("source", encoding="utf8")
        (root / "reports/v7.html").write_text(
            '<html>TEOHE V7 Qwen <table><tr></tr></table></html>', encoding="utf8")
        with (redirect_stdout(StringIO()), patch.object(package, "ROOT", root),
              patch.object(package, "verified_inputs", return_value=[]),
              patch.object(package, "release_version", return_value="0.2.0"),
              patch.object(package, "check_output", return_value="\0".join(names).encode()),
              patch.object(package, "deliverables", return_value=[])):
            yield root


class V7Packaging(unittest.TestCase):
    def test_edition_and_submission_share_the_reviewed_sources(self):
        with archive_project() as root:
            directory = root / "reports"
            old = directory / "TEOHE-0.2.0-v6-submission.zip"
            old.write_bytes(b"previous revision")
            for submission, kind in ((False, "source"), (True, "submission")):
                package.package(submission, edition="v7")
                target = directory / f"TEOHE-0.2.0-v7-{kind}.zip"
                expected = sha256(target.read_bytes()).hexdigest()
                self.assertEqual(target.with_suffix(".zip.sha256").read_text().split()[0], expected)
                with ZipFile(target) as archive:
                    entries = archive.namelist()
                    self.assertIn("TEOHE/reports/v7.qmd", entries)
                    self.assertIn("TEOHE/report/v7.lua", entries)
                    self.assertIn("TEOHE/docs/prompts/v7/format.md", entries)
                    self.assertIn("TEOHE/data/v7/smoke.json", entries)
                    self.assertEqual("TEOHE/reports/v7.html" in entries, submission)
            self.assertEqual(old.read_bytes(), b"previous revision")

    def test_default_edition_still_exports_v6_without_v7_html(self):
        with archive_project() as root:
            package.package(True)
            with ZipFile(root / "reports/TEOHE-0.2.0-v6-submission.zip") as archive:
                self.assertNotIn("TEOHE/reports/v7.html", archive.namelist())

    def test_reject_incomplete_live_output_or_invalid_edition(self):
        with archive_project() as root:
            for bad in ("TEOHE V7 Qwen", "<table>TEOHE V7 unrelated</table>",
                        '<table id="v7-results">TEOHE V7 Qwen</table>'):
                (root / "reports/v7.html").write_text(bad, encoding="utf8")
                with self.assertRaises(ValueError):
                    package.package(True, edition="v7")
            with self.assertRaises(ValueError):
                package.package(True, edition="../untrusted")
            self.assertFalse(list((root / "reports").glob("*.zip")))

    def test_refuse_unreviewed_raw_logs_models_and_agent_instructions(self):
        for name in ("reports/extra.qmd", "reports/generated.html", "data/v7/live.jsonl",
                     "data/other/model.safetensors", "scripts/AGENTS.md",
                     "docs/prompts/v7/replay.log", "live/logs/transcript.txt"):
            with self.subTest(name=name), archive_project(name):
                with self.assertRaises(ValueError):
                    list(package.files())

    def test_existing_bundle_cannot_be_replaced_with_different_evidence(self):
        with archive_project() as root:
            target = root / "reports/TEOHE-0.2.0-v7-source.zip"
            package.package(edition="v7")
            original = target.read_bytes()
            package.package(edition="v7")
            self.assertEqual(target.read_bytes(), original)
            (root / "reports/v7.qmd").write_text("new revision", encoding="utf8")
            with self.assertRaises(FileExistsError):
                package.package(edition="v7")
            self.assertEqual(target.read_bytes(), original)
