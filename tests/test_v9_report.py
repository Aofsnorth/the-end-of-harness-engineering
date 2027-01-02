"""V9 report and audit unit tests. Synthetic rows are not study evidence."""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import report_v9
from report_v9 import ROOT, comparison, panel, summarize

TASKS = json.loads((ROOT / "data/v7/pilot.json").read_bytes())["tasks"]
V9_ID = "v9-00000000-0000-4000-8000-000000000001"
SOURCE_ID = "dory-00000000-0000-4000-8000-000000000002"


def make_row(arm, task, label, *, pass_=True, calls=1, reply=True, error=None, ms=5):
    result = {
        "pass": pass_ if error is None else False,
        "error": error,
        "ms": ms,
        "calls": calls,
        "hintCount": 0,
        "checks": 0,
        "input": None,
        "output": None,
        "answer": "",
    }
    events = []
    if calls:
        events.append({"kind": "dispatch", "data": {"role": "worker", "promptHash": "a" * 64}})
        receipt = {"sent": True, "systemHash": "b" * 64, "systemChars": 10}
        if reply:
            receipt["reply"] = {
                "answer": "x",
                "input": 2,
                "output": 3,
                "cached": 0,
                "model": label,
                "finish": "stop",
            }
            result["input"], result["output"] = 2, 3
        else:
            receipt["error"] = error or "timeout"
            result["error"] = error or "timeout"
            result["pass"] = False
        events.append({"kind": "receipt", "data": receipt})
    elif reply:
        result["input"], result["output"] = 0, 0
    events.append({"kind": "elapsed", "data": ms})
    events.append({"kind": "score", "data": result})
    return {"arm": arm, "task": task, "result": result, "events": events}


def head(backend, model, source, source_sha, *, loops=None):
    return {
        "id": V9_ID,
        "backend": backend,
        "model": model,
        "protocol": "c" * 64,
        "source": source,
        "sourceSha256": source_sha,
        "setup": 7,
        "loops": loops,
        "started": "2026-01-01T00:00:00.000Z",
        "git": {"head": "d" * 64, "dirty": False},
    }


def baseline_head(model, *, loops=None):
    return {
        "id": SOURCE_ID,
        "backend": "local",
        "model": model,
        "setup": 11,
        "loops": loops,
    }


class SummaryTests(unittest.TestCase):
    def test_dory_cuda_requires_matching_depth_and_reports_measured_time(self):
        model = "dory2-local"
        protocol = (ROOT / "data/v9/dory.sha256").read_text().strip()
        header = dict(head("local", model, SOURCE_ID, "e" * 64, loops=2),
                      schema="TEOHE-v9-dory-1", key="dory2", protocol=protocol)

        def source(run, *, source=False):
            if source:
                controls = [make_row(a, t, model) for a in ("v7Hybrid", "teohe8") for t in TASKS]
                return baseline_head(model, loops=2), controls, "e" * 64
            return header, [make_row("teohe9", t, model) for t in TASKS], "f" * 64

        with patch.object(report_v9, "read_log", side_effect=source):
            run = report_v9.audit(V9_ID)
            self.assertEqual(run["groups"]["teohe9"]["msPerPass"], (7 + 8 * 5) / 8)
            self.assertIn("1 of 1 comparable panel", report_v9.overview([run]))
            self.assertIn("1 dari 1 panel", report_v9.overview([run], "id"))
            header.update(loops=3, key="dory3")
            with self.assertRaisesRegex(ValueError, "depth mismatch"):
                report_v9.audit(V9_ID)

    def test_partial_receipts_are_counted_but_unit_costs_are_suppressed(self):
        rows = [
            make_row("teohe9", "js-center", "m", pass_=True, ms=5),
            make_row("teohe9", "py-root", "m", pass_=False, calls=1, reply=False, error="timeout", ms=7),
        ]
        group = summarize(rows, "teohe9", 11)
        self.assertFalse(group["complete"])
        self.assertEqual(group["errors"], 1)
        self.assertEqual(group["errorCounts"], {"timeout": 1})
        self.assertEqual((group["calls"], group["replies"], group["observedTokens"]), (2, 1, 5))
        self.assertIsNone(group["tokens"])
        self.assertIsNone(group["tokensPerPass"])
        self.assertEqual(group["ms"], 23)
        self.assertIsNone(group["msPerPass"])
        self.assertEqual(group["reportedModels"], {"m": 1})
        self.assertIsNone(group["tasks"]["py-root"]["input"])
        self.assertEqual(group["tasks"]["js-center"]["ms"], 5)

    def test_simulated_trace_hides_time_but_keeps_costs_and_counts_local(self):
        rows = [
            make_row("teohe9", "js-center", "m", pass_=True, ms=5),
            make_row("teohe9", "py-root", "m", pass_=True, calls=0, ms=9),
        ]
        group = summarize(rows, "teohe9", 11, simulated=True)
        self.assertTrue(group["simulated"])
        self.assertTrue(group["complete"])
        self.assertIsNone(group["setup"])
        self.assertIsNone(group["ms"])
        self.assertIsNone(group["msPerPass"])
        self.assertEqual(group["tokensPerPass"], 2.5)
        self.assertEqual(group["localPass"], 1)
        self.assertIsNone(group["tasks"]["js-center"]["ms"])
        self.assertEqual((group["passed"], group["n"]), (2, 2))

    def test_no_solutions_has_no_unit_cost(self):
        group = summarize([make_row("teohe9", "js-center", "m", pass_=False)], "teohe9", 0)
        self.assertEqual(group["passed"], 0)
        self.assertIsNone(group["tokensPerPass"])
        self.assertIsNone(group["msPerPass"])


class ComparisonTests(unittest.TestCase):
    def group(self, label, passed, *, complete=True, reported=None):
        tasks = {task: {"pass": task in passed} for task in TASKS}
        return {
            "complete": complete,
            "reportedModels": {label: 1} if reported is None else reported,
            "tasks": tasks,
        }

    def test_only_complete_groups_with_verified_model_labels_are_compared(self):
        model = "Qwen/Qwen2.5-Coder-0.5B-Instruct"
        v9 = self.group(model, {"js-center", "py-root"})
        v7 = self.group(model, {"js-center"})
        result = comparison(v9, v7, model)
        self.assertEqual(result, {"gained": ["py-root"], "lost": [], "wins": 1, "losses": 0,
                                  "ties": 7, "noRegression": True})
        self.assertIsNone(comparison(v9, v7, "cbai/deepseek-v4.1-flash"))
        self.assertIsNone(comparison(v9, self.group(model, {"js-center"}, complete=False), model))
        for label in ("auto", "unknown", "other"):
            self.assertIsNone(comparison(self.group(label, {"js-center"}),
                                         self.group(label, {"js-center"}), model))
        self.assertIsNone(comparison(self.group(model, {"js-center"}, reported={}),
                                     self.group(model, {"js-center"}, reported={}), model))
        suffix = "deepseek-v4.1-flash"
        self.assertIsNotNone(comparison(self.group(suffix, {"js-center"}),
                                        self.group(suffix, {"js-center"}),
                                        "cbai/" + suffix))
        mixed = self.group(suffix, {"js-center"}, reported={suffix: 2, "auto": 1})
        self.assertIsNone(comparison(mixed, self.group(suffix, {"js-center"}), "cbai/" + suffix))

    def test_panel_discloses_trace_simulation_and_auto_identity(self):
        model = "qd/mmodel_latest"
        run = {
            "backend": "trace",
            "model": model,
            "label": model + " (unverified)",
            "loops": 2,
            "reportedModels": {"auto": 4},
            "groups": {
                arm: summarize([make_row(arm, "js-center", "auto")], arm, 7, simulated=True)
                for arm in ("v7Hybrid", "teohe8", "teohe9")
            },
            "pairs": {"v7Hybrid": None, "teohe8": None},
        }
        text = panel(run)
        self.assertIn("Counterfactual without new V9 inference", text)
        self.assertIn("V9 time is not shown", text)
        self.assertIn("The `auto` response label does not confirm model identity", text)
        self.assertIn("do not prove MiniMax M4", text)
        self.assertIn("k = 2", text)
        self.assertIn("excluded from comparison", text)
        indonesian = panel(run, "id")
        self.assertIn("Kontrafaktual tanpa inferensi V9 baru", indonesian)
        self.assertIn("Waktu V9 tidak ditampilkan", indonesian)
        self.assertIn("Label respons `auto` tidak memastikan identitas model", indonesian)
        self.assertIn("tidak membuktikan MiniMax M4", indonesian)
        self.assertIn("dikecualikan dari perbandingan", indonesian)


class AuditValidationTests(unittest.TestCase):
    def test_read_log_rejects_invalid_ids_and_bad_source_checksum(self):
        with self.assertRaisesRegex(ValueError, "Invalid run ID"):
            report_v9.read_log("not-a-run")
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "logs").mkdir()
            path = root / "logs" / (SOURCE_ID + ".jsonl")
            path.write_bytes(b"{}\n")
            (root / "logs" / (SOURCE_ID + ".jsonl.sha256")).write_text("0" * 64 + "\n")
            with patch.object(report_v9, "ROOT", root):
                with self.assertRaisesRegex(ValueError, "Log checksum mismatch"):
                    report_v9.read_log(SOURCE_ID, source=True)

    def fixture(self, model, label, *, backend="trace", mode_extra=None):
        base_rows = [make_row(arm, task, label) for task in TASKS
                     for arm in ("v7Hybrid", "teohe8")]
        if backend == "api":
            rows = [make_row(arm, task, label) for task in TASKS
                    for arm in ("v7Hybrid", "teohe8", "teohe9")]
            run_head = head("api", model, None, None)
        else:
            rows = [make_row("teohe9", task, label) for task in TASKS]
            run_head = head(backend, model, SOURCE_ID, "basechk", loops=1)
        base_head = baseline_head(model, loops=1)
        if mode_extra:
            run_head.update(mode_extra)
        run_rows = list(rows)

        def read_log(run, *, source=False):
            if source:
                return base_head, list(base_rows), "basechk"
            return run_head, list(run_rows), "runchecksum"

        return run_head, base_head, read_log

    def test_trace_audit_recomputes_pairs_and_simulates_only_v9(self):
        model = "Qwen/Qwen2.5-Coder-0.5B-Instruct"
        run_head, _, read_log = self.fixture(model, model)
        with patch.object(report_v9, "read_log", side_effect=read_log):
            run = report_v9.audit(V9_ID)
        self.assertEqual(run["backend"], "trace")
        self.assertEqual(run["label"], model)
        self.assertTrue(run["groups"]["teohe9"]["simulated"])
        self.assertIsNone(run["groups"]["teohe9"]["ms"])
        self.assertFalse(run["groups"]["v7Hybrid"]["simulated"])
        self.assertEqual(run["groups"]["v7Hybrid"]["ms"], 11 + 8 * 5)
        self.assertIsNotNone(run["pairs"]["v7Hybrid"])
        self.assertEqual(run["pairs"]["v7Hybrid"]["ties"], 8)

    def test_auto_label_is_marked_unverified_and_excluded_from_pairs(self):
        run_head, _, read_log = self.fixture("qd/mmodel_latest", "auto")
        with patch.object(report_v9, "read_log", side_effect=read_log):
            run = report_v9.audit(V9_ID)
        self.assertIn("(unverified)", run["label"])
        self.assertIsNone(run["pairs"]["v7Hybrid"])
        self.assertIsNone(run["pairs"]["teohe8"])
        self.assertIn("do not prove MiniMax M4", panel(run))
        self.assertIn("tidak membuktikan MiniMax M4", panel(run, "id"))

    def test_api_audit_requires_all_three_arms_and_matching_suffix(self):
        model = "cbai/deepseek-v4.1-flash"
        _, _, read_log = self.fixture(model, "deepseek-v4.1-flash", backend="api")
        with patch.object(report_v9, "read_log", side_effect=read_log):
            run = report_v9.audit(V9_ID)
        self.assertEqual(run["backend"], "api")
        self.assertEqual(run["label"], model)
        self.assertEqual(run["groups"]["teohe9"]["n"], 8)
        self.assertIsNotNone(run["pairs"]["teohe8"])
        run_head, _, read_log = self.fixture(model, "deepseek-v4.1-flash", backend="api")
        base_side = read_log

        def short(run, *, source=False):
            head_, rows, digest = base_side(run, source=source)
            return head_, rows[:-1], digest

        with patch.object(report_v9, "read_log", side_effect=short):
            with self.assertRaisesRegex(ValueError, "Expected three API arms"):
                report_v9.audit(V9_ID)

    def test_rejects_baseline_model_mismatch_bad_loops_and_wrong_arms(self):
        model = "Qwen/Qwen2.5-Coder-0.5B-Instruct"
        run_head, base_head, read_log = self.fixture(model, model)

        def mismatch(run, *, source=False):
            head_, rows, digest = read_log(run, source=source)
            return ({**head_, "model": "other"} if source else head_), rows, digest

        with patch.object(report_v9, "read_log", side_effect=mismatch):
            with self.assertRaisesRegex(ValueError, "Baseline mismatch"):
                report_v9.audit(V9_ID)
        base_loops = baseline_head(model, loops=5)

        def bad_loops(run, *, source=False):
            head_, rows, digest = read_log(run, source=source)
            return (base_loops if source else head_), rows, digest

        with patch.object(report_v9, "read_log", side_effect=bad_loops):
            with self.assertRaisesRegex(ValueError, "Invalid loop count"):
                report_v9.audit(V9_ID)

        def wrong_arm(run, *, source=False):
            head_, rows, digest = read_log(run, source=source)
            if not source:
                rows[0]["arm"] = "teohe8"
            return head_, rows, digest

        with patch.object(report_v9, "read_log", side_effect=wrong_arm):
            with self.assertRaisesRegex(ValueError, "Expected V9 trials only"):
                report_v9.audit(V9_ID)


if __name__ == "__main__":
    unittest.main()
