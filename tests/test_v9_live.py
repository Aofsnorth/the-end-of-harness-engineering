"""V9 launcher integration tests. No checkpoints or inference are loaded."""
from contextlib import contextmanager
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

LIVE = Path(__file__).resolve().parents[1] / "live"
sys.path.insert(0, str(LIVE))
import v9

ROOT = Path(__file__).resolve().parents[1]


@contextmanager
def no_lock():
    yield


class V9LauncherTests(unittest.TestCase):
    def test_keys_and_profiles_match_frozen_study_config(self):
        cfg = json.loads((ROOT / "data/v9/study.json").read_bytes())
        self.assertEqual(v9.LOCAL_KEYS, (*v9.GPU_KEYS, v9.CPU_KEY))
        self.assertEqual(set(cfg["baselines"]), {*v9.LOCAL_KEYS, *v9.TRACE_KEYS})
        for key in v9.LOCAL_KEYS:
            self.assertTrue((ROOT / "data/profiles" / f"{key}.json").is_file())
            self.assertTrue((ROOT / "data/v9/study.json").is_file())

    def test_worker_requires_isolated_python(self):
        with patch.object(v9, "sys", SimpleNamespace(flags=SimpleNamespace(isolated=False))):
            with self.assertRaisesRegex(RuntimeError, "Worker requires isolated Python"):
                v9.worker("lfm3", "v9-00000000-0000-4000-8000-000000000001")

    def test_worker_launches_node_with_loopback_port_and_profile_device(self):
        run = "v9-00000000-0000-4000-8000-000000000001"
        profile = {"model": "fixture", "revision": "rev"}
        runtime = SimpleNamespace(info={"model": "fixture", "format": "safetensors BF16"})

        @contextmanager
        def loopback(_runtime):
            yield 34567

        result = SimpleNamespace(returncode=9)
        with (patch.object(v9, "sys", SimpleNamespace(flags=SimpleNamespace(isolated=True))),
              patch.object(v9, "profile_for", return_value=profile),
              patch.object(v9, "load_runtime", return_value=runtime) as load,
              patch.object(v9, "annotate") as annotate,
              patch.object(v9, "loopback", side_effect=loopback),
              patch.object(v9.subprocess, "run", return_value=result) as invoke,
              patch("builtins.print")):
            self.assertEqual(v9.worker("lfm3", run), 9)
        load.assert_called_once_with("lfm3", profile)
        annotate.assert_called_once_with(runtime, profile, "cuda:0")
        self.assertEqual(invoke.call_args.args[0],
                         ["node", "scripts/v9.mts", "local", run, "lfm3", "34567"])
        self.assertEqual(invoke.call_args.kwargs, {"cwd": v9.ROOT, "check": False})

    def test_cpu_worker_requires_cached_checkpoint_before_loading_runtime(self):
        profile = {"model": "fixture", "revision": "rev", "files": ["w.bin"]}

        @contextmanager
        def loopback(_runtime):
            yield 34568

        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            with (patch.object(v9, "sys", SimpleNamespace(flags=SimpleNamespace(isolated=True))),
                  patch.object(v9, "ROOT", root),
                  patch.object(v9, "profile_for", return_value=profile),
                  patch.object(v9, "load_runtime") as load,
                  patch.object(v9, "loopback", side_effect=loopback),
                  patch.object(v9.subprocess, "run",
                               return_value=SimpleNamespace(returncode=0)) as invoke,
                  patch("builtins.print")):
                with self.assertRaisesRegex(FileNotFoundError, "cached Qwen checkpoint"):
                    v9.worker("qwen-coder", "v9-00000000-0000-4000-8000-000000000001")
                load.assert_not_called()
                invoke.assert_not_called()
                folder = root / ".local/models/rev"
                folder.mkdir(parents=True)
                (folder / "w.bin").write_bytes(b"x")
                runtime = SimpleNamespace(info={"model": "fixture", "format": "safetensors FP32"})
                load.return_value = runtime
                with patch.object(v9, "annotate") as annotate:
                    self.assertEqual(v9.worker("qwen-coder",
                                               "v9-00000000-0000-4000-8000-000000000001"), 0)
                load.assert_called_once_with("qwen-coder", profile)
                annotate.assert_called_once_with(runtime, profile, "cpu")

    def test_launch_propagates_only_cli_paths_and_hides_provider_secrets(self):
        seen = []

        def fake_run(command, **kwargs):
            seen.append((command, kwargs))
            return SimpleNamespace(returncode=0)

        with (patch.dict("os.environ", {"NINEROUTER_KEY": "fixture"}),
              patch.object(v9, "exclusive_model", no_lock),
              patch.object(v9, "verify_reference_inputs"),
              patch.object(v9, "ensure_pi_deps"),
              patch.object(v9, "profile_for", return_value={"model": "fixture"}),
              patch.object(v9, "model_env",
                           return_value={"APPDATA": "home", "CUDA_VISIBLE_DEVICES": ""}),
              patch.object(v9, "worker_env",
                           return_value={"TEOHE_OPENCODE_EXE": "/abs/opencode",
                                         "TEOHE_OMP_EXE": "/abs/omp",
                                         "CUDA_VISIBLE_DEVICES": "",
                                         "OMP_NUM_THREADS": "2"}),
              patch.object(v9, "provision", return_value="python"),
              patch.object(v9.subprocess, "run", side_effect=fake_run)):
            run = v9.launch("lfm3")
        self.assertRegex(run, r"^v9-[0-9a-f-]{36}$")
        self.assertEqual(len(seen), 1)
        command, kwargs = seen[0]
        self.assertEqual(command[:4], ["python", "-I", "-B", "-u"])
        self.assertEqual(Path(command[4]), LIVE / "v9.py")
        self.assertEqual(command[5:], ["--profile", "lfm3", "--worker", run])
        self.assertTrue(kwargs["check"])
        env = kwargs["env"]
        self.assertEqual(env["TEOHE_OPENCODE_EXE"], "/abs/opencode")
        self.assertEqual(env["TEOHE_OMP_EXE"], "/abs/omp")
        self.assertEqual(env["CUDA_VISIBLE_DEVICES"], "")
        self.assertNotIn("OMP_NUM_THREADS", env)
        self.assertNotIn("NINEROUTER_KEY", env)
        self.assertFalse(Path(env["APPDATA"]).exists())

    def test_trace_starts_v9_node_and_replay_then_reports(self):
        with patch.object(v9.subprocess, "run") as invoke:
            run = v9.trace("dory2")
        self.assertRegex(run, r"^v9-[0-9a-f-]{36}$")
        self.assertEqual(invoke.call_args.args[0],
                         ["node", "scripts/v9.mts", "trace", run, "dory2"])
        self.assertTrue(invoke.call_args.kwargs["check"])
        with patch.object(v9.subprocess, "run") as invoke:
            v9.replay_and_report([run])
        self.assertEqual([call.args[0] for call in invoke.call_args_list], [
            ["node", "scripts/v9.mts", "replay", run],
            [sys.executable, "scripts/report_v9.py", run],
        ])


if __name__ == "__main__":
    unittest.main()
