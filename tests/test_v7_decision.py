"""Synthetic boundary cases for the independent V7 auditor."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from v7_decision import check_decision, verdict
from v7_stats import crossing, break_even


class ProjectionTests(unittest.TestCase):
    def test_exact_fractional_and_nonpositive_savings(self):
        exact = crossing(120, 60, 3)
        self.assertEqual((exact["even"], exact["cheaper"]), (6, 7))
        fractional = crossing(121, 60, 3)
        self.assertEqual((fractional["even"], fractional["cheaper"]), (7, 7))
        for extra, saved, expected in [(0, 0, "equal"), (1, 0, "never"), (1, -1, "never"),
                                       (-1, 0, "cheaper"), (0, 1, "cheaper"), (-1, -1, "temporary")]:
            self.assertEqual(crossing(extra, saved, 1)["status"], expected)
        self.assertEqual(crossing(-120, -20, 1)["dearer"], 7)
        with self.assertRaises(ValueError):
            crossing(1, 2, 0)

    def test_equal_totals_with_changed_winners_are_not_equivalent(self):
        arms = [dict(arm="teohe6"), dict(arm="teohe7")]
        self.assertIsNone(break_even(arms, dict(wins=1, losses=1)))


class DeploymentAuditTests(unittest.TestCase):
    def setUp(self):
        self.thresholds = dict(timeTolerance=.1, tokenTolerance=0)
        self.cost = dict(n=1, errors=0, passed=1, ms=100, tokens=4, msPerPass=100, tokensPerPass=4)

    def test_boundaries_and_pair_regression(self):
        for ms, tokens, lost, reason in [(90, 4, 0, "tie"), (89, 4, 0, "improved"),
                                         (89, 5, 0, "cost-increase"), (111, 3, 0, "cost-increase"),
                                         (89, 4, 1, "regression")]:
            candidate = dict(self.cost, msPerPass=ms, tokensPerPass=tokens)
            self.assertEqual(verdict(16, 32, self.cost, candidate, lost, self.thresholds), reason)

    def test_tampered_proposal_selection_and_deployment_are_rejected(self):
        base, child = dict(initialChecks=16), dict(initialChecks=32)
        config = dict(options=[16, 32], thresholds=self.thresholds)
        rows = []
        for phase, arm in [("development", "parent"), ("validation", "candidate"),
                           ("validation", "parent"), ("evaluation", "teohe7")]:
            result = {"error": None, "pass": True, "ms": 100, "calls": 1, "input": 3, "output": 1}
            snap = dict(kind="snapshot", data=dict(policy=child if arm == "candidate" else base))
            rows.append(dict(task=phase, arm=arm, phase=phase, result=result, events=[snap]))
        record = dict(parent=base, candidate=child, selected=base, before=self.cost, after=self.cost,
                      lost=0, accepted=False, reason="tie")
        self.assertEqual(check_decision(config, rows, record), record)
        for changes in [dict(accepted=True), dict(reason="improved"), dict(lost=1), dict(selected=child)]:
            with self.assertRaisesRegex(ValueError, "decision"):
                check_decision(config, rows, dict(record, **changes))
        changed = deepcopy(rows)
        changed[0]["result"]["calls"] = 0
        with self.assertRaisesRegex(ValueError, "decision"):
            check_decision(config, changed, record)
        rows[-1]["events"][0]["data"]["policy"] = child
        with self.assertRaisesRegex(ValueError, "snapshot"):
            check_decision(config, rows, record)
