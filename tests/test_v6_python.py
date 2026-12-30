"""Offline tests of the secondary trusted program execution, no model calls."""
import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import v6_python as native


class PythonIntegration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.programs = native.sources()

    def run_answer(self, task, answer):
        return native.assess(self.programs, {"task": task, "answer": answer})

    def test_original_transitions_are_red_and_reference_transitions_are_green(self):
        pairs = {
            "py-search": ("x", "x + 1"),
            "py-lis": ("y+1", "Math.max(x, y + 1)"),
            "py-root": ("Math.abs(x - y)", "Math.abs(x - y*y)"),
            "py-pack": ("Math.min(1,Math.max(0,y-x))", "Math.min(1,Math.max(0,y-x+1))"),
        }
        self.assertEqual(set(pairs), set(native.SITES))
        for task, (original, repair) in pairs.items():
            with self.subTest(task=task):
                self.assertFalse(self.run_answer(task, original)["pass"])
                self.assertEqual(self.run_answer(task, repair),
                                 {"pass": True, "tests": 8, "reason": None})

    def test_trusted_sources_and_license_are_pinned(self):
        with TemporaryDirectory() as directory:
            dest = Path(directory) / "py"
            shutil.copytree(native.ROOT, dest)
            for path in dest.iterdir():
                data = path.read_bytes()
                path.write_bytes(data + b"\n")
                with self.assertRaisesRegex(ValueError, "Unverified"):
                    native.sources(dest)
                path.write_bytes(data)

    def test_rejects_python_syntax_and_extra_output(self):
        for text in ["x; print(0)", "__import__('os')", "return x", "x\ny", "x # comment",
                     "Math.random()", "x.__class__", "Math.abs(x, y)", "Math.max()", "x[0]",
                     "(x, y)", "1 and 2", "x//2", "x**y", "0x10", "00", "x++", "", "+",
                     "x" * 193, "Math.abs(*x)", "Math.max(x,y,1,2,3,4,5,6,7)",
                     "+ " * 25 + "x", "x*" * 70 + "y"]:
            with self.subTest(text=text):
                self.assertEqual(self.run_answer("py-lis", text),
                                 {"pass": False, "tests": 0, "reason": "expression"})

    def test_numeric_semantics_and_range(self):
        def arithmetic(text):
            return native.calculate(native.parse(text), 3, 7)
        self.assertEqual(arithmetic("-y%x"), -1)
        self.assertEqual(arithmetic("Math.min(x)+Math.max(y)"), 10)
        self.assertEqual(arithmetic("Math.ceil(y/x)-Math.floor(y/x)"), 1)
        self.assertEqual(arithmetic("Math.abs(+x-y)*2+1"), 9)
        for text in ("x/0", "x%(y-y)", "9"*50, "10000000*10000000"):
            with self.assertRaisesRegex(native.Rejected, "arithmetic"):
                arithmetic(text)

    def test_wrong_lis_record_cannot_create_an_uninitialized_tail(self):
        # Previous record two, incoming length zero. Setting the record to
        # three would leave ends[3] uninitialized in the following iteration.
        step = native.Step("py-lis", native.parse("x+1"))
        with self.assertRaisesRegex(native.Rejected, "contract"):
            step(2, 0)
        self.assertEqual(self.run_answer("py-lis", "x+1")["reason"], "contract")
        self.assertTrue(self.run_answer("py-lis", "Math.max(x,y+1)")["pass"])

    def test_nontermination_and_bad_domains_fail_locally(self):
        for task, expression, reason in [
                ("py-search", "x", "contract"), ("py-search", "x+1/2", "contract"),
                ("py-root", "1", "budget"), ("py-root", "-1", "contract"),
                ("py-pack", "y+2", "contract"), ("py-pack", "x/0", "arithmetic"),
                ("py-root", "0", "result")]:
            self.assertEqual(self.run_answer(task, expression)["reason"], reason)

    def test_untrusted_requests_cannot_change_fixture_arguments(self):
        for payload in [None, [], {"task": ["py-root"], "answer": "x"},
                        {"task": "py-root", "answer": 1},
                        {"task": "../py-lis", "answer": "x"},
                        {"task": "py-root", "answer": "x", "args": []}]:
            self.assertEqual(native.assess(self.programs, payload)["reason"], "request")

    def test_stream_is_bounded_and_preserves_one_response_per_line(self):
        payloads = [b'{"task":"py-root","answer":"x","answer":"1"}', b'{', b'\xff',
                    b'x'*20000, b'{"task":"py-search","answer":"x+1"}']
        run = subprocess.run([sys.executable, "-I", str(Path(native.__file__))],
                             input=b"\n".join(payloads), capture_output=True, check=True, timeout=10)
        rows = list(map(json.loads, run.stdout.splitlines()))
        self.assertEqual([row["reason"] for row in rows], ["request"]*4 + [None])
        self.assertEqual(rows[-1], {"pass": True, "tests": 8, "reason": None})
