"""Contract tests for edition-aware research bundles, entirely in temporary folders."""
from contextlib import contextmanager, redirect_stdout
from copy import deepcopy
from hashlib import sha256
from io import StringIO
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import package


def smoke_summary():
    return dict(id="v7-test", checksum="a" * 64, config="data/v7/smoke.json", key="qwen-coder",
                setup={"errors": 0}, evaluation={"errors": 0}, messages={"all": {"calls": 1}},
                git={"head": None, "dirty": None})


def save_report(root, summary, html=None):
    """Local fixture for archive integrity only. No model or performance claims."""
    folder = root / "logs" / (summary["id"] + "-report")
    folder.mkdir(parents=True, exist_ok=True)
    if html is None:
        html = f'<html>TEOHE V7 Qwen <table></table>{summary["id"]} {summary["checksum"]}</html>'
    for source in (root / "reports/v7.qmd", root / "report/v7.lua"):
        (folder / source.name).write_bytes(source.read_bytes())
    (folder / "summary.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf8")
    (folder / "v7.html").write_bytes(html.encode())
    (root / "reports/v7.html").write_bytes(html.encode())
    receipt = dict(id=summary["id"], checksum=summary["checksum"], html=sha256(html.encode()).hexdigest())
    (folder / "v7.html.sha256").write_text(receipt["html"] + "\n", encoding="ascii")
    (root / "reports/v7.json").write_text(json.dumps(receipt), encoding="utf8")


@contextmanager
def archive_project(*extra, summary=None):
    """A tiny inventory for testing assembly, independent of Git or a live study."""
    with TemporaryDirectory() as temp:
        root = Path(temp)
        names = ["reports/capstone.qmd", "reports/v7.qmd", "report/v7.lua",
                 "data/v7/smoke.json", "docs/prompts/v7/format.md", *extra]
        for name in names:
            path = root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text("source", encoding="utf8")
        if summary is None:
            summary = smoke_summary()
        save_report(root, summary)
        with (redirect_stdout(StringIO()), patch.object(package, "ROOT", root),
              patch.object(package.audit_v7, "audit", return_value=deepcopy(summary)),
              patch.object(package, "verified_inputs", return_value=[]),
              patch.object(package, "release_version", return_value="0.2.0"),
              patch.object(package, "check_output", return_value="\0".join(names).encode()),
              patch.object(package, "deliverables", return_value=[])):
            yield root


class V7Packaging(unittest.TestCase):
    def test_noncanonical_root_keeps_in_tree_files_and_rejects_external_files(self):
        with archive_project() as root, TemporaryDirectory() as other:
            # A portable alias for the same directory, even without Windows short names.
            alias = root / "data" / ".."
            self.assertNotEqual(alias, alias.resolve())
            with patch.object(package, "ROOT", alias):
                package.package(edition="v7")
                with ZipFile(root / "reports/TEOHE-0.2.0-v7-source.zip") as archive:
                    self.assertEqual(archive.read("TEOHE/data/v7/smoke.json"), b"source")

                outside = Path(other) / "unexpected.json"
                outside.write_text("outside", encoding="utf8")
                with patch.object(package, "deliverables", return_value=[("data/unexpected.json", outside)]):
                    with self.assertRaisesRegex(ValueError, "Invalid release file data/unexpected.json"):
                        package.package(True, edition="v7")
                self.assertFalse((root / "reports/TEOHE-0.2.0-v7-submission.zip").exists())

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
                    self.assertNotIn("TEOHE/reports/v7.json", entries)
                    self.assertFalse(any(item.startswith("TEOHE/logs/") for item in entries))
                    if submission:
                        package.audit_v7.audit.assert_called_once_with("v7-test")
                    else:
                        package.audit_v7.audit.assert_not_called()
            self.assertEqual(old.read_bytes(), b"previous revision")

    def test_default_edition_still_exports_v6_without_v7_html(self):
        with archive_project() as root:
            package.package(True)
            with ZipFile(root / "reports/TEOHE-0.2.0-v6-submission.zip") as archive:
                self.assertNotIn("TEOHE/reports/v7.html", archive.namelist())

    def test_reject_incomplete_live_output_or_invalid_edition(self):
        with archive_project() as root:
            for bad in ("TEOHE V7 Qwen", "<table>TEOHE V7 unrelated</table>",
                        '<table id="v7-results">TEOHE V7 Qwen</table>',
                        '<table>TEOHE V7 Qwen</table>'):
                save_report(root, smoke_summary(), bad)
                with self.assertRaises(ValueError):
                    package.package(True, edition="v7")
            with self.assertRaises(ValueError):
                package.package(True, edition="../untrusted")
            self.assertFalse(list((root / "reports").glob("*.zip")))

    def test_reports_are_bound_to_one_audited_log(self):
        for name in ("reports/v7.html", "logs/v7-test-report/v7.html", "report/v7.lua", "reports/v7.qmd",
                     "logs/v7-test-report/v7.html.sha256", "logs/v7-test-report/summary.json", "reports/v7.json"):
            with self.subTest(name=name), archive_project() as root:
                path = root / name
                if name.endswith(".json"):
                    data = json.loads(path.read_text())
                    data["checksum"] = "b" * 64
                    path.write_text(json.dumps(data))
                else:
                    path.write_bytes(path.read_bytes() + b"stale")
                with self.assertRaises(ValueError):
                    package.package(True, edition="v7")
                self.assertFalse(list((root / "reports").glob("*.zip")))

    def test_audit_failure_or_missing_receipt_blocks_only_v7_submission(self):
        with archive_project() as root:
            package.audit_v7.audit.side_effect = ValueError("Changed V7 plan")
            with self.assertRaisesRegex(ValueError, "Changed V7 plan"):
                package.package(True, edition="v7")
            (root / "reports/v7.json").unlink()
            with self.assertRaises(FileNotFoundError):
                package.package(True, edition="v7")
            package.package(edition="v7")
            package.package(True, edition="v6")

    def test_even_consistent_artifacts_require_a_successful_cpu_smoke(self):
        for change in ({"config": "data/v7/pilot.json"}, {"key": "lfm3"}, {"setup": {"errors": 1}},
                       {"evaluation": {"errors": 1}}, {"messages": {"all": {"calls": 0}}}):
            with self.subTest(change=change), archive_project(summary=smoke_summary() | change):
                with self.assertRaisesRegex(ValueError, "successful V7 CPU smoke"):
                    package.package(True, edition="v7")

    def test_require_the_same_clean_checkout_when_git_is_available(self):
        head = "1" * 64
        for recorded, dirty, changes in ((head, False, b""), ("2" * 64, False, b""),
                                         (head, True, b""), (head, False, b" M README.md"),
                                         (None, None, b"")):
            summary = smoke_summary() | {"git": {"head": recorded, "dirty": dirty}}
            with self.subTest(git=summary["git"], changes=changes), archive_project(summary=summary) as root:
                (root / ".git").mkdir()
                with patch.object(package, "check_output", side_effect=[(head + "\n").encode(), changes]):
                    if recorded == head and not dirty and not changes:
                        self.assertEqual(package.cpu_report()[0], "reports/v7.html")
                    else:
                        with self.assertRaisesRegex(ValueError, "same clean Git checkout"):
                            package.cpu_report()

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
