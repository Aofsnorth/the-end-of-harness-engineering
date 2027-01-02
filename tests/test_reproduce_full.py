"""Unit tests for the end-to-end V6 reproduction orchestrator (no GPU required)."""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
sys.path.insert(0, str(SCRIPTS))
from audit_transfer import DATA
from reproduce_full import result_code, validate_run_id
from replica_compare import build_comparison, compare_model, read_run
from replica_report import write_report_files


class ReproduceFullTests(unittest.TestCase):
    def test_repeated_failure_with_different_error_is_not_agreement(self):
        path = DATA / "v6/lfm3.jsonl"
        orig, repl = (read_run(path, "lfm3") for _ in range(2))
        failed = next(r for r in repl["results"]["pi"].values() if not r["pass"])
        failed["error"] = "timeout"
        diff = compare_model(orig, repl)
        self.assertEqual(diff["agreedTrials"], 55)
        self.assertEqual(diff["mismatches"][0]["replicationError"], "timeout")

    def test_runtime_and_system_changes_block_a_successful_exit(self):
        orig = {k: read_run(DATA / "v6" / f"{k}.jsonl", k) for k in ("lfm3", "nanbeige")}
        repl = {k: read_run(DATA / "v6" / f"{k}.jsonl", k) for k in orig}
        codes = dict.fromkeys(orig, 0)
        self.assertEqual(result_code(build_comparison("unit", orig, repl, codes)), 0)
        self.assertEqual(result_code(build_comparison("unit", orig, repl, {**codes, "lfm3": 1})), 2)
        self.assertEqual(result_code(build_comparison("unit", orig, repl, {**codes, "lfm3": 2})), 2)
        repl["lfm3"]["runtime"]["torch"] = "unplanned"
        repl["nanbeige"]["piBundle"] = "changed"
        repl["nanbeige"]["messages"]["systemDigest"] = "changed"
        comparison = build_comparison("unit", orig, repl, codes)
        self.assertEqual(result_code(comparison), 3)
        self.assertFalse(comparison["models"][0]["identity"]["runtime"])
        self.assertFalse(comparison["models"][1]["identity"]["piBundle"])
        self.assertFalse(comparison["models"][1]["identity"]["system"])

    def test_validate_run_id_enforces_safe_prefix_and_length(self):
        self.assertEqual(validate_run_id("repro-v6-20261230-120000"), "repro-v6-20261230-120000")
        for bad in ("", "Bad", "../evil", "a" * 51, "has space", "under_score"):
            with self.assertRaises(ValueError):
                validate_run_id(bad)

    def test_reference_comparison_matches_identically(self):
        orig = {k: read_run(DATA / "v6" / f"{k}.jsonl", k) for k in ("lfm3", "nanbeige")}
        report = build_comparison("unit-check", orig, orig, {"lfm3": 0, "nanbeige": 0})
        self.assertEqual(report["overallAgreedTrials"], 112)
        self.assertEqual(report["overallTotalTrials"], 112)
        self.assertTrue(report["allIdentityMatched"])
        self.assertEqual(report["totalReplicationErrors"], 0)
        with TemporaryDirectory() as tmp:
            json_path, md_path, qmd_path = write_report_files(Path(tmp) / "out", report)
            self.assertEqual(json.loads(json_path.read_text(encoding="utf8"))["overallAgreedTrials"], 112)
            md_text = md_path.read_text(encoding="utf8")
            qmd_text = qmd_path.read_text(encoding="utf8")
            self.assertIn("112/112", md_text)
            self.assertIn("embed-resources: true", qmd_text)
            self.assertNotIn("{{<", qmd_text)
            self.assertNotIn("```{", qmd_text)

    def test_report_language_defaults_to_english_with_indonesian_option(self):
        orig = {k: read_run(DATA / "v6" / f"{k}.jsonl", k) for k in ("lfm3", "nanbeige")}
        report = build_comparison("unit-lang", orig, orig, {"lfm3": 0, "nanbeige": 0})
        with TemporaryDirectory() as tmp:
            _, _, qmd_en = write_report_files(Path(tmp) / "en", report)
            text = qmd_en.read_text(encoding="utf8")
            self.assertIn("lang: en", text)
            self.assertIn("TEOHE V6 experiment replication", text)
            self.assertNotIn("Replikasi eksperimen", text)
            _, md_id, qmd_id = write_report_files(Path(tmp) / "id", report, lang="id")
            text = qmd_id.read_text(encoding="utf8")
            self.assertIn("lang: id", text)
            self.assertIn("Replikasi eksperimen TEOHE V6", text)
            self.assertIn("Replikasi eksperimen TEOHE V6", md_id.read_text(encoding="utf8"))

    def test_compare_model_reports_flipped_outcome_and_error_honestly(self):
        orig = read_run(DATA / "v6" / "nanbeige.jsonl", "nanbeige")
        repl = read_run(DATA / "v6" / "nanbeige.jsonl", "nanbeige")
        repl["results"]["teohe6"]["py-lis"] = dict(
            repl["results"]["teohe6"]["py-lis"],
            **{"pass": False, "error": "timeout", "input": None, "output": None},
        )
        from audit_v6 import ARMS, TARGET, aggregate, compare

        repl["totals"] = {
            arm: aggregate(group, repl["setupMs"] if arm in ("local6", TARGET) else 0)
            for arm, group in repl["results"].items()
        }
        repl["contrasts"] = {
            arm: compare(arm, repl["results"], repl["totals"], repl["setupMs"])
            for arm in ARMS
            if arm != TARGET
        }
        diff = compare_model(orig, repl)
        self.assertEqual(diff["agreedTrials"], 55)
        self.assertEqual(diff["totalTrials"], 56)
        self.assertEqual(diff["totalErrors"], 1)
        self.assertEqual(len(diff["mismatches"]), 1)
        self.assertEqual(diff["mismatches"][0]["arm"], "teohe6")
        self.assertEqual(diff["mismatches"][0]["task"], "py-lis")
        self.assertEqual(diff["mismatches"][0]["replicationError"], "timeout")
        v6_row = next(a for a in diff["arms"] if a["arm"] == "teohe6")
        self.assertEqual(v6_row["originalPassed"], 8)
        self.assertEqual(v6_row["replicationPassed"], 7)
        self.assertEqual(v6_row["deltaPassed"], -1)
        self.assertIsNone(v6_row["replicationTokens"])

    def test_read_run_rejects_bad_checksum(self):
        with TemporaryDirectory() as tmp:
            log = Path(tmp) / "fake.jsonl"
            log.write_text("{}\n", encoding="utf8")
            log.with_suffix(".jsonl.sha256").write_text("0" * 64 + "\n", encoding="utf8")
            with self.assertRaisesRegex(ValueError, "Checksum mismatch"):
                read_run(log, "lfm3")
