"""Synthetic accounting fixtures only. No inference or model scoring."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from audit_fresh import ARMS, TARGET, recount


def fixture():
    rows, ledger, groups, contrasts = [], [], [], []
    for arm in ARMS:
        local = arm == "searchOnly"
        # One failed dispatch makes token totals unknown, even with eleven successes.
        count = 0 if local else 11 if arm == "retry4" else 12
        tokens = 0 if local else None if count == 11 else 36
        groups.append(dict(arm=arm, passed=count, checks=12, calls=0 if local else 12, ms=120,
                           tokens=tokens, msPerPass=120 / count if count else None,
                           tokensPerPass=3 if count == 12 else None))
        if arm != TARGET:
            contrasts.append(dict(arm=arm, wins=12-count, ties=count, losses=0,
                                  exact=None if count == 12 else 1 if count == 11 else 2 / 4096))
        for i in range(12):
            task = str(i)
            error = "provider" if arm == "retry4" and i == 11 else None
            usage = dict(input=0 if local else 2, output=0 if local else 1)
            result = {"pass": i < count, "error": error, "checks": 1, "ms": 10,
                      "calls": 0 if local else 1, **(dict(input=None, output=None) if error else usage)}
            events = [] if local else [
                dict(kind="dispatch"),
                dict(kind="completion", data=dict(failure=error) if error else dict(usage=usage)),
            ]
            events.extend([dict(kind="check"), dict(kind="score", data=result.copy())])
            rows.append(dict(task=task, arm=arm, result=result, events=events))
            ledger.append({"study": "fixture", "arm": arm, "task": task, "rep": "1",
                           "pass": str(i < count).lower(), "ms": "10", "error": error or "",
                           "tokens": "NA" if error else "0" if local else "3"})
    return rows, [dict(name="fixture", groups=groups, contrasts=contrasts)], ledger


class FreshAccounting(unittest.TestCase):
    def test_zero_success_and_unknown_usage(self):
        rows, summary, ledger = fixture()
        recount("fixture", rows, summary, ledger)
        next(g for g in summary[0]["groups"] if g["arm"] == "retry4")["tokens"] = 33
        with self.assertRaisesRegex(ValueError, "Aggregate mismatch"):
            recount("fixture", rows, summary, ledger)

    def test_altered_usage_or_csv(self):
        rows, summary, ledger = fixture()
        ledger[0]["ms"] = "1"
        with self.assertRaisesRegex(ValueError, "CSV mismatch"):
            recount("fixture", rows, summary, ledger)
        rows[0]["events"][1]["data"]["usage"]["output"] = 8
        with self.assertRaisesRegex(ValueError, "Token ledger"):
            recount("fixture", rows, summary, ledger)

    def test_altered_exact_probability_and_task_pairing(self):
        rows, summary, ledger = fixture()
        summary[0]["contrasts"][-1]["exact"] = 0
        with self.assertRaisesRegex(ValueError, "Paired result"):
            recount("fixture", rows, summary, ledger)
        rows[0]["task"] = ledger[0]["task"] = "replacement"
        with self.assertRaisesRegex(ValueError, "Unpaired"):
            recount("fixture", rows, summary, ledger)
