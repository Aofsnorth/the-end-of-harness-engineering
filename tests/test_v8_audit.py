"""Independent accounting tests for V8. Fixture counts are never study results."""
from copy import deepcopy
from pathlib import Path
from shutil import copyfile
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from audit_v8 import ADAPTERS, ROOT, group, validate_row, verify_adapters


class AdapterTests(unittest.TestCase):
    def test_guard_existing_adapters_on_replay(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            for entry in ["data/harness-plan.json", *(f"src/harness/{a}.mts" for a in ADAPTERS)]:
                path = root / entry
                path.parent.mkdir(parents=True, exist_ok=True)
                copyfile(ROOT / entry, path)
            path.write_bytes(path.read_text(encoding="utf8").replace("\n", "\r\n").encode("utf8"))
            verify_adapters(root)
            path.write_bytes(path.read_bytes() + b"// modified")
            with self.assertRaisesRegex(ValueError, "Changed CLI adapter"):
                verify_adapters(root)


class LedgerTests(unittest.TestCase):
    def setUp(self):
        result = {"pass": True, "error": None, "ms": 5, "calls": 1, "hintCount": 0, "checks": 0,
                  "input": 2, "output": 3}
        self.row = dict(task="example", arm="teohe8", result=result, events=[
            dict(kind="dispatch"), dict(kind="receipt", data=dict(sent=True, reply=dict(input=2, output=3))),
            dict(kind="elapsed", data=5), dict(kind="score", data=deepcopy(result))])

    def test_invalid_measured_cost_or_clock_rejected(self):
        self.assertEqual(len(validate_row(self.row)), 1)
        for key in ("input", "output", "calls", "ms", "hintCount", "checks"):
            changed = deepcopy(self.row)
            changed["result"][key] += 1
            changed["events"][-1]["data"] = changed["result"]
            with self.subTest(key=key), self.assertRaises(ValueError):
                validate_row(changed)

    def test_charge_every_trial_and_setup_once(self):
        failed = deepcopy(self.row)
        failed["result"]["pass"] = False
        both = [self.row, failed]
        self.assertEqual(group(both, "teohe8", 7)["msPerPass"], 17)
        self.assertEqual(group(both, "teohe8", 7)["tokensPerPass"], 10)
        failed["result"]["error"] = "timeout"
        self.assertIsNone(group(both, "teohe8", 7)["msPerPass"])
        self.assertIsNone(group(both, "teohe8", 7)["tokensPerPass"])
