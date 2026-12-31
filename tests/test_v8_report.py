"""Regression tests for report rendering. No inference is simulated."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from report_v8 import evidence, provenance, table


class ReportTests(unittest.TestCase):
    def setUp(self):
        self.run_info = dict(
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
        row.update(passed=2, tokensPerPass=50, msPerPass=1234)
        self.assertIn("| 2/3 | 0 | 3 | 0 | 100 | 50,000 | 1,234 |", table([row]))
