"""V7 backend contracts only. The byte tokenizer is not a performance measurement."""
from contextlib import contextmanager
from http.client import HTTPConnection
from http.server import HTTPServer
from io import BytesIO
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from threading import Thread
from types import SimpleNamespace
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "live"))

from v7 import check_args, exclusive_model, launch, model_env, profile_for
from v7_http import Handler, count_tokens, measured_infer
from v7_server import annotate, controller


class ByteTokenizer:
    def get_chat_template(self):
        return "fixture-v1"

    def apply_chat_template(self, messages, *, tokenize, add_generation_prompt, enable_thinking):
        assert add_generation_prompt and not tokenize and not enable_thinking
        return "".join(m["role"] + "|" + m["content"] + "\n" for m in messages) + "assistant|"

    def encode(self, text, *, add_special_tokens):
        assert not add_special_tokens
        return list(text.encode("utf8"))


def fixture():
    info = dict(model="unit/test", context=128, maxOutput=8, toolExecution=False, concurrency=1)
    runtime = SimpleNamespace(info=info, tokenizer=ByteTokenizer(), calls=0)

    def infer(messages):
        runtime.calls += 1
        result = count_tokens(runtime, messages)
        return {k: result[k] for k in ("rendered", "input", "systemStandalone")}

    runtime.infer = infer
    return runtime


def request():
    return dict(model="unit/test", tools=[], messages=[
        {"role": "system", "content": "fixed"},
        {"role": "user", "content": "réparer"},
    ])


@contextmanager
def server_for(runtime):
    with HTTPServer(("127.0.0.1", 0), Handler) as server:
        server.runtime, server.system = runtime, "fixed"
        worker = Thread(target=server.serve_forever, args=(0.01,), daemon=True)
        worker.start()
        try:
            yield server.server_port
        finally:
            server.shutdown()
            worker.join()


def exchange(port, path, data=None, *, expect_rejection=False, **headers):
    body = json.dumps(data) if isinstance(data, dict) else data
    if body:
        headers.setdefault("Content-Type", "application/json")
    conn = HTTPConnection("127.0.0.1", port, timeout=2)
    try:
        if expect_rejection:
            # A peer rejecting headers can close with unread bytes and cause
            # WinError 10053. Wait for permission before sending any body.
            headers.update({"Expect": "100-continue", "Content-Length": str(len(body))})
            conn.request("POST", path, None, headers)
        else:
            conn.request("POST" if body else "GET", path, body, headers)
        response = conn.getresponse()
        return response.status, json.loads(response.read())
    finally:
        conn.close()


class RequestContract(unittest.TestCase):
    def test_count_exact_template_and_stop_before_generation_at_overflow(self):
        runtime, messages = fixture(), request()["messages"]
        estimate = count_tokens(runtime, messages)
        self.assertIn("assistant|", estimate["rendered"])
        self.assertEqual(estimate["input"], len(estimate["rendered"].encode()))
        runtime.info["context"] = estimate["input"] + estimate["maxOutput"]
        self.assertTrue(count_tokens(runtime, messages)["fits"])
        measured_infer(runtime, messages)
        messages[1]["content"] += "x"
        self.assertFalse(count_tokens(runtime, messages)["fits"])
        with self.assertRaisesRegex(ValueError, "Context"):
            measured_infer(runtime, messages)
        self.assertEqual(runtime.calls, 1)

    def test_reject_drift_in_backend_usage(self):
        for key in ("rendered", "input", "systemStandalone"):
            runtime = fixture()
            infer = runtime.infer
            runtime.infer = lambda messages: {**infer(messages), key: "tampered"}
            with self.assertRaisesRegex(RuntimeError, "mismatch"):
                measured_infer(runtime, request()["messages"])

    def test_loopback_meta_count_and_infer(self):
        runtime = fixture()
        with server_for(runtime) as port:
            self.assertEqual(exchange(port, "/v1/meta"), (200, runtime.info))
            status, predicted = exchange(port, "/v1/count", request())
            self.assertEqual(status, 200)
            self.assertEqual(runtime.calls, 0)
            status, usage = exchange(port, "/v1/infer", request())
            self.assertEqual(status, 200)
            self.assertEqual(usage["input"], predicted["input"])
            self.assertEqual(runtime.calls, 1)
            runtime.info["context"] = 2
            self.assertFalse(exchange(port, "/v1/count", request())[1]["fits"])
            self.assertEqual(exchange(port, "/v1/infer", request())[0], 400)
            self.assertEqual(runtime.calls, 1)

    def test_reject_bad_envelopes_and_stale_inputs_before_dispatch(self):
        runtime, payload = fixture(), request()
        stale = request()
        stale["messages"][0]["content"] = "old session\nfixed"
        with server_for(runtime) as port:
            for headers in (dict(Host="foreign.example"), dict(Origin="null")):
                self.assertEqual(exchange(port, "/v1/meta", **headers)[0], 403)
                self.assertEqual(exchange(port, "/v1/infer", payload, expect_rejection=True, **headers)[0], 403)
            for path in ("/v1/count", "/v1/infer"):
                for item in (stale, {**payload, "model": "other"}, {**payload, "tools": ["shell"]},
                             {**payload, "session": "prior"}, {**payload, "messages": payload["messages"] * 2},
                             '{"model":"bad","model":"unit/test"}'):
                    self.assertEqual(exchange(port, path, item)[0], 400)
                self.assertEqual(exchange(port, path, " " * 65537, expect_rejection=True)[0], 400)
            self.assertEqual(exchange(port, "/v1/unknown", payload, expect_rejection=True)[0], 403)
            self.assertEqual(runtime.calls, 0)

    def test_oversized_body_is_rejected_before_reading_even_if_already_buffered(self):
        for path in ("/v1/count", "/v1/infer"):
            handler = Handler.__new__(Handler)
            handler.path = path
            handler.local = lambda: True
            handler.headers = Handler.MessageClass()
            handler.headers["Content-Length"] = "65537"
            handler.headers["Content-Type"] = "application/json"
            handler.rfile = BytesIO(b" " * 65537)
            with patch.object(handler, "send") as send:
                handler.do_POST()
                send.assert_called_once_with(400, {"error": "Invalid request"})
            self.assertEqual(handler.rfile.tell(), 0)


class EnvironmentContract(unittest.TestCase):
    def test_mismatched_plan_rejected_before_provisioning(self):
        with (patch("v7.load_profile", return_value={"profiles": ["qwen-coder"]}),
              patch("v7.exclusive_model", side_effect=AssertionError("unexpected launch")),
              self.assertRaisesRegex(ValueError, "not approved")):
            launch("nanbeige", "test-plan", "data/v7/smoke.json")

    def test_validate_effective_mode_probe_placement_and_template(self):
        runtime = fixture()
        profile = dict(runtime.info)
        runtime.infer = lambda messages: {"text": "fixture"}
        runtime.generation = SimpleNamespace(do_sample=False, num_beams=1, max_new_tokens=8,
                                             repetition_penalty=1.0, get_generation_mode=lambda:
                                             SimpleNamespace(value="greedy_search"))
        runtime.model = SimpleNamespace(device="cpu", _prepare_generation_config=lambda cfg: (cfg, {}))
        with self.assertRaisesRegex(RuntimeError, "Loaded runtime"):
            annotate(runtime, profile, "cuda:0")
        annotate(runtime, profile, "cpu")
        self.assertRegex(runtime.info["templateSha256"], r"^[a-f0-9]{64}$")
        self.assertTrue(runtime.info["probe"]["valid"])
        runtime.generation.do_sample = True
        with self.assertRaisesRegex(RuntimeError, "generation"):
            annotate(runtime, profile, "cpu")

    def test_controller_closes_server_even_if_node_raises(self):
        ports = []

        def fail(command, **kwargs):
            port = int(command[5])
            ports.append(port)
            self.assertEqual(exchange(port, "/v1/meta")[0], 200)
            raise RuntimeError("synthetic abort")

        with patch("v7_server.subprocess.run", side_effect=fail):
            with self.assertRaisesRegex(RuntimeError, "synthetic abort"):
                controller(fixture(), "test", "stop", "data/v7/smoke.json")
        with self.assertRaises(OSError):
            exchange(ports[0], "/v1/meta")

    def test_only_local_identifiers_and_config_paths(self):
        check_args("qwen-coder", "new-1", "data/v7/smoke.json")
        for value in ("../other", "--bad", "name/path", "a" * 61, ""):
            with self.assertRaises(ValueError):
                check_args(value, "new", "data/v7/smoke.json")
            with self.assertRaises(ValueError):
                check_args("qwen-coder", value, "data/v7/smoke.json")
        for value in ("../config.json", "data/v7/../unsafe.json", "data/v7/other.py"):
            with self.assertRaises(ValueError):
                check_args("lfm3", "valid", value)

    def test_local_profiles_match_their_frozen_studies(self):
        for key in ("qwen-coder", "lfm3", "nanbeige"):
            self.assertEqual(profile_for(key)["tokenizerRevision"], profile_for(key)["revision"])

    def test_private_home_no_provider_secrets_or_ambient_python(self):
        parent = {"PATH": "tools", "PYTHONPATH": "foreign", "HF_TOKEN": "test", "NODE_OPTIONS": "foreign",
                  "TEOHE_PI_JS": "foreign", "API_KEY": "test", "CUDA_VISIBLE_DEVICES": "7"}
        with TemporaryDirectory() as tmp:
            env = model_env("qwen-coder", Path(tmp), parent)
            self.assertEqual(env["HOME"], tmp)
            self.assertEqual(env["CUDA_VISIBLE_DEVICES"], "")
            self.assertEqual(env["HF_HUB_OFFLINE"], "1")
            self.assertNotEqual(env["TEOHE_PI_JS"], parent["TEOHE_PI_JS"])
            self.assertFalse({"PYTHONPATH", "HF_TOKEN", "API_KEY", "NODE_OPTIONS"} & env.keys())
            self.assertEqual(model_env("lfm3", Path(tmp), parent)["CUDA_VISIBLE_DEVICES"], "7")

    def test_inductor_uses_ephemeral_cache_without_user_identity(self):
        with TemporaryDirectory() as tmp:
            env = model_env("qwen-coder", Path(tmp), {"USERNAME": "private", "USER": "private"})
            self.assertEqual(env.get("TORCHINDUCTOR_CACHE_DIR"), str(Path(tmp) / "inductor"))
            self.assertNotIn("private", env.values())

    def test_concurrent_launch_fails_and_lock_is_released_after_abort(self):
        with TemporaryDirectory() as temp:
            root = Path(temp)
            with self.assertRaisesRegex(ValueError, "abort"):
                with exclusive_model(root):
                    with self.assertRaisesRegex(RuntimeError, "active"):
                        with exclusive_model(root):
                            self.fail("Double reservation")
                    raise ValueError("abort")
            with exclusive_model(root):
                pass
