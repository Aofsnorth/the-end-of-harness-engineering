"""Changes to the actual request, including history and tool leakage, must be detectable."""
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from audit_prompts import audit_messages
from audit_transfer import DATA


class PromptIsolation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        head, *cls.rows = map(json.loads, (DATA / "v6/lfm3.jsonl").read_text(encoding="utf8").splitlines())
        cls.model = head["engine"]["model"]
        cls.example = next(r for r in cls.rows if r["result"]["calls"] > 1)

    def test_original_has_consistent_accounting_per_call(self):
        stats = audit_messages(self.rows, self.model)
        calls = sum(r["result"]["calls"] for r in self.rows)
        self.assertGreater(calls, 0)
        self.assertEqual(stats["all"]["calls"], calls)
        self.assertEqual(stats["all"]["systemStandalone"], stats["systemTokens"] * calls)
        self.assertEqual(stats["all"]["input"], sum(r["result"]["input"] for r in self.rows))

    def test_rejects_shared_prefix_even_if_model_metadata_is_valid(self):
        row = deepcopy(self.example)
        for event in row["events"]:
            if event["kind"] == "completion":
                system = event["data"]["request"]["messages"][0]
                system["content"] = "Previous session\n" + system["content"]
        with self.assertRaisesRegex(ValueError, "system message"):
            audit_messages([row], self.model)

    def test_rejects_other_session_identity_history_cache_or_tools(self):
        for label, mutate in (
            ("model", lambda d: d["request"].update(model="foreign")),
            ("prior answer", lambda d: d["request"]["messages"].insert(1, {"role": "assistant", "content": "x"})),
            ("user", lambda d: d["request"]["messages"][1].update(content="wrong task")),
            ("system", lambda d: d["request"]["messages"][0].update(content="stale session")),
            ("tool definition", lambda d: d["request"].update(tools=["reader"])),
            ("tool use", lambda d: d.update(tools=["reader"])),
            ("tool tokens", lambda d: d["usage"].update(toolDelta=5)),
            ("cache", lambda d: d["usage"].update(cacheRead=1)),
            ("length", lambda d: d["usage"].update(systemStandalone=0)),
        ):
            with self.subTest(label=label):
                row = deepcopy(self.example)
                mutate(next(e["data"] for e in row["events"] if e["kind"] == "completion"))
                with self.assertRaises(ValueError):
                    audit_messages([row], self.model)
