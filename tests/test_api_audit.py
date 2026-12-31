"""Synthetic ledger checks. No API calls or claims about model performance."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from audit_api import check


class GatewayAudit(unittest.TestCase):
    def setUp(self):
        self.header = dict(config=dict(taskIds=["sample"], arms=["pi"], maxCalls=1), setupMs=4)
        result = dict(calls=1, input=20, output=2, ms=11, **{"pass": False})
        events = [dict(kind="dispatch"), dict(kind="completion", data=dict(model="fixture", input=20, output=2)),
                  dict(kind="score", data=result)]
        self.rows = [dict(task="sample", arm="pi", result=result, events=events)]
        self.group = dict(arm="pi", n=1, setup=0, ms=11, input=20, output=2, calls=1, hints=0,
                          passed=0, localPass=0, msPerPass=None, tokensPerPass=None)
        self.footer = dict(kind="summary", groups=[self.group])

    def test_recounts_calls_and_keeps_zero_solutions_undefined(self):
        metrics, labels = check(self.header, self.rows, self.footer)
        self.assertEqual(labels, {"fixture": 1})
        self.assertIsNone(metrics[0]["tokensPerPass"])

    def test_missing_duplicate_or_manipulated_results_fail(self):
        for rows in ([], self.rows * 2):
            with self.assertRaisesRegex(ValueError, "trial"):
                check(self.header, rows, self.footer)
        with self.assertRaisesRegex(ValueError, "summary"):
            check(self.header, self.rows, dict(self.footer, groups=[dict(self.group, passed=1)]))
        self.rows[0]["events"][1]["data"]["output"] += 1
        with self.assertRaisesRegex(ValueError, "usage"):
            check(self.header, self.rows, self.footer)
