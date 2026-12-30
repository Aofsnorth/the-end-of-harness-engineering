"""Negative fixtures for accounting, not model performance evidence."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from audit_v7 import check_trial, check_order, identifier, unique
from v7_stats import describe, check_groups, compare


def example(arm, passed=True):
    result = {"error": None, "ms": 20, "verifyMs": 5, "calls": 0, "checks": 0, "cached": 0,
              "guardRejected": 0, "input": 0, "output": 0, "pass": passed}
    return {"arm": arm, "task": "example", "repeat": 0, "phase": "evaluation", "result": result,
            "events": [{"kind": "elapsed", "data": 15}, {"kind": "elapsed", "data": 20},
                       {"kind": "score", "data": deepcopy(result)}]}


class AuditTests(unittest.TestCase):
    def test_actual_score_time_and_ledger_are_all_required(self):
        row = example("teohe7")
        check_trial(row)
        for field, value in [("verifyMs", 3), ("pass", False), ("input", 1), ("calls", 2)]:
            changed = deepcopy(row)
            changed["result"][field] = value
            with self.assertRaises(ValueError):
                check_trial(changed)
        with self.assertRaises(ValueError):
            unique([("a", 1), ("a", 2)])
        with self.assertRaises(ValueError):
            identifier("../file")

    def test_trials_charge_failures_and_learning_even_on_rollback(self):
        extra = {"ms": 5, "tokens": 60}
        rows = [example("teohe7"), example("teohe7", False)]
        stats = describe("teohe7", rows, 2, extra)
        self.assertEqual(stats["msPerPass"], 47)
        self.assertEqual(stats["tokensPerPass"], 60)
        self.assertIsNone(describe("teohe7", rows[1:], 2, extra)["msPerPass"])
        rows[1]["result"]["error"] = "provider"
        self.assertIsNone(describe("teohe7", rows, 2, extra)["tokensPerPass"])
        with self.assertRaises(ValueError):
            check_groups([stats], [dict(stats, calls=42)])

    def test_repeated_trials_do_not_count_as_independent_samples(self):
        rows = [example("teohe7"), example("teohe6", False)]
        self.assertEqual(compare(rows, 1)["wins"], 1)
        self.assertIsNone(compare(rows, 2)["exact"])
        with self.assertRaises(ValueError):
            compare(rows[:1], 1)

    def test_plan_requires_exact_paired_schedule(self):
        rows = [example("teohe7"), example("teohe6")]
        config = dict(development=[], validation=[], tasks=["example"], repeats=1,
                      arms=["teohe6", "teohe7"])
        plan = dict(config=config, order=rows)
        check_order(plan, rows)
        for changed in [list(reversed(rows)), rows[:1], rows * 2]:
            with self.assertRaises(ValueError):
                check_order(plan, changed)
