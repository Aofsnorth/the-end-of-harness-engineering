"""Regression tests for report rendering. No inference is simulated."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from report_v8 import breakdown, evidence, provenance, table, token_chart


class ReportTests(unittest.TestCase):
    def setUp(self):
        self.run_info = dict(
            protocol="a" * 64, plan={"maxCallsPerModel": 4, "maxTokensPerModel": 4096},
            id="example", model="example", git=dict(head="a" * 64, dirty=False),
            started="2026-12-31T05:00:00.000Z", slots=1, calls=1, replies=1,
            observedTokens=20, cachedTokens=None, setup=0, reportedModels={"auto": 1},
            errors={"context-limit": 1}, taskResults=[dict(error="context-limit")],
            versions={"omp": "1.0.0"}, pi="1.0.0", checksum="b" * 64,
        )

    def test_exclude_failed_or_unmeasured_studies(self):
        for calls, error in [(1, "context-limit"), (0, None)]:
            self.run_info.update(calls=calls, errors={error: 1} if error else {},
                                 taskResults=[dict(error=error)])
            report = evidence(self.run_info)
            self.assertIn("Tidak ada peringkat", report)
            self.assertNotIn("Token/lulus", report)
            self.assertIn(self.run_info["checksum"], report)

    def test_plain_metadata_only(self):
        self.assertIn("bersih", provenance(self.run_info))
        self.run_info["git"]["dirty"] = True
        self.assertIn("perubahan lokal", provenance(self.run_info))
        self.run_info["git"] = dict(head=None, dirty=None)
        self.assertIn("tanpa metadata Git", provenance(self.run_info))
        for changed in (dict(versions={"omp": "1.0\n# heading"}), dict(started="invalid"),
                        dict(git=dict(head="<script>", dirty=False))):
            with self.assertRaises(ValueError):
                provenance({**self.run_info, **changed})

    def test_no_solution_has_no_unit_cost(self):
        row = dict(arm="pi", passed=0, n=3, localPass=0, calls=3, hints=0, tokens=100,
                   tokensPerPass=None, msPerPass=None)
        self.assertIn("| 0/3 | 0 | 3 | 0 | 100 | NA | NA |", table([row]))
        self.assertEqual(token_chart([row]), "")
        row.update(passed=2, tokensPerPass=50, msPerPass=1234)
        self.assertIn("| 2/3 | 0 | 3 | 0 | 100 | 50,000 | 1,234 |", table([row]))
        chart = token_chart([row, {**row, "arm": "teohe8", "tokensPerPass": 25}])
        for part in ("aria-label=", "<figcaption>", 'width="183.00"', "V8 · 2/3", "50,000"):
            self.assertIn(part, chart)

    def test_never_add_cache_to_input_or_infer_system_token_count(self):
        single = dict(arm="pi", input=12, output=2, cached=10, chars=51)
        group = dict(arm="pi", calls=2, tokens=28)
        receipts = [single, {**single, "chars": 63}]
        self.assertIn("| Pi | 2 | 57,000 | 24 | 20 | 4 |", breakdown(receipts, [group]))
        receipts[-1]["cached"] = None
        self.assertIn("| 24 | NA | 4 |", breakdown(receipts, [group]))
        with self.assertRaisesRegex(ValueError, "Unmatched usage"):
            breakdown(receipts[:1], [group])
        self.assertIn("| 0 | NA | 0 | 0 | 0 |", breakdown([], [dict(arm="pi", calls=0, tokens=0)]))
