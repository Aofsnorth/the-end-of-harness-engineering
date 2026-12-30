"""Test the independent accountant against perturbed copies of recorded events."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from audit_v6 import aggregate, check_usage, read_rows


class V6AccountingTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.setup, cls.rows = read_rows("lfm3")

    def test_rejects_changed_inference_cost(self):
        row = deepcopy(next(r for r in self.rows
                            if r["result"]["calls"] and r["result"]["error"] is None))
        check_usage(row)
        reply = next(e for e in row["events"] if e["kind"] == "completion")
        reply["data"]["usage"]["input"] += 1
        with self.assertRaisesRegex(ValueError, "Token ledger"):
            check_usage(row)

    def test_rejects_changed_guard_event(self):
        row = deepcopy(next(r for r in self.rows if r["result"]["checks"]))
        check_usage(row)
        event = next(e["data"] for e in row["events"] if e["kind"] == "check")
        event["rejected"] = not event["rejected"]
        with self.assertRaisesRegex(ValueError, "Check ledger"):
            check_usage(row)

    def test_investment_is_charged_once_and_failed_work_is_included(self):
        results = {r["task"]: r["result"] for r in self.rows if r["arm"] == "teohe6"}
        total = aggregate(results, self.setup)
        ms = sum(r["ms"] for r in results.values()) + self.setup
        solved = sum(r["pass"] for r in results.values())
        self.assertEqual(total["chargedMsPerPass"], ms / solved if solved else None)
        self.assertEqual(total["tokens"], aggregate(results, 0)["tokens"])
