"""Loopback contract tests. Synthetic token counts here are not model evidence."""
from http.client import HTTPConnection
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "live"))
import v8_cpu


def send(port, route, body=None, headers=None):
    client = HTTPConnection("127.0.0.1", port, timeout=3)
    try:
        if body is None:
            client.request("GET", route, headers=headers or {})
        else:
            data = body if isinstance(body, bytes) else json.dumps(body).encode("utf8")
            client.request("POST", route, data, {"Content-Type": "application/json"})
        response = client.getresponse()
        return response.status, json.loads(response.read())
    finally:
        client.close()


class CpuContract(unittest.TestCase):
    def setUp(self):
        tokenizer = SimpleNamespace(
            apply_chat_template=lambda messages, **kw: "|".join(m["content"] for m in messages),
            encode=lambda text, **kw: text.encode("utf8"),
        )
        self.runtime = SimpleNamespace(info=dict(model="fixture", revision="test", context=64, maxOutput=8),
                                       tokenizer=tokenizer)
        self.payload = dict(model="fixture", messages=[dict(role="system", content="arm"),
                                                       dict(role="user", content="repair")])

    def test_distinct_system_prompts_use_the_same_measurement_contract(self):
        def infer(messages):
            return dict(v8_cpu.count_tokens(self.runtime, messages), text="result", output=1)
        self.runtime.infer = infer
        with v8_cpu.loopback(self.runtime) as port:
            self.assertEqual(send(port, "/v1/meta"), (200, self.runtime.info))
            for system in ("short", "arm with more context"):
                self.payload["messages"][0]["content"] = system
                status, prediction = send(port, "/v1/count", self.payload)
                self.assertEqual(status, 200)
                status, actual = send(port, "/v1/infer", self.payload)
                self.assertEqual(status, 200)
                self.assertEqual(actual["input"], len(system + "|repair"))
                self.assertEqual(actual["input"], prediction["input"])
            self.runtime.infer = lambda messages: {"input": 0}
            self.assertEqual(send(port, "/v1/infer", self.payload)[0], 500)

    def test_invalid_requests_never_start_generation(self):
        with v8_cpu.loopback(self.runtime) as port:
            for headers in (dict(Host="other"), dict(Origin="null")):
                self.assertEqual(send(port, "/v1/meta", headers=headers)[0], 403)
            for invalid in ({"model": "wrong"}, {"messages": []}, {"tools": ["shell"]},
                            {"messages": [dict(role="system", content="x" * 60),
                                          self.payload["messages"][1]]}):
                self.assertEqual(send(port, "/v1/infer", self.payload | invalid)[0], 400)
            self.assertEqual(send(port, "/v1/infer", b'{"model":1,"model":2}')[0], 400)

    def test_isolated_worker_has_no_provider_secrets_and_propagates_exit_status(self):
        with (patch.dict("os.environ", {"NINEROUTER_KEY": "fixture", "TEOHE_OPENCODE_EXE": sys.executable}),
              patch.object(v8_cpu, "exclusive_model"),
              patch.object(v8_cpu, "verify_reference_inputs"),
              patch.object(v8_cpu, "ensure_pi_deps"),
              patch.object(v8_cpu, "provision", return_value="python"),
              patch.object(v8_cpu.subprocess, "run", return_value=SimpleNamespace(returncode=13)) as run):
            self.assertEqual(v8_cpu.launch(), 13)
            self.assertIn("-I", run.call_args.args[0])
            env = run.call_args.kwargs["env"]
            self.assertNotIn("NINEROUTER_KEY", env)
            self.assertEqual(Path(env["TEOHE_OPENCODE_EXE"]), Path(sys.executable).resolve())
            self.assertEqual(env["APPDATA"], env["HOME"])
            self.assertEqual(env["CUDA_VISIBLE_DEVICES"], "")
            self.assertFalse(Path(env["HOME"]).exists())

    def test_controller_receives_only_the_dynamic_loopback_port(self):
        with (patch.object(v8_cpu, "load_runtime", return_value=self.runtime),
              patch("builtins.print"),
              patch.object(v8_cpu, "annotate"),
              patch.object(v8_cpu.subprocess, "run", return_value=SimpleNamespace(returncode=7)) as run):
            self.assertEqual(v8_cpu.serve(False), 7)
            command = run.call_args.args[0]
            self.assertEqual(command[:-1], ["node", "scripts/v8.mts", "local"])
            self.assertTrue(0 < int(command[-1]) <= 65535)
