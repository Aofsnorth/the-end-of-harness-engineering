"""CPU demo configuration and request safeguards. Does not measure AI performance."""
from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import tomllib
from types import SimpleNamespace
import unittest

ROOT = Path(__file__).resolve().parents[1]


def load_source(name, path):
    spec = spec_from_file_location(name, ROOT / path)
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


launcher = load_source("cpu_launcher", "live/cpu.py")
adapter = load_source("cpu_serve", "live/cpu/serve.py")


class CpuDemoTests(unittest.TestCase):
    def test_cpu_lock_pins_both_platforms_and_hashes(self):
        lock = tomllib.loads((launcher.PROJECT / "uv.lock").read_text(encoding="utf8"))
        self.assertEqual(lock["requires-python"], "==3.12.16")
        packages = [p for p in lock["package"] if "registry" in p["source"]]
        self.assertFalse(any(p["name"].startswith("nvidia-") for p in packages))
        for package in packages:
            self.assertTrue(package["wheels"])
            for wheel in package["wheels"]:
                self.assertRegex(wheel["hash"], r"^sha256:[0-9a-f]{64}$")
        torch, = [p for p in packages if p["name"] == "torch"]
        self.assertEqual(torch["version"], "2.10.0+cpu")
        for platform in ["win_amd64", "manylinux_2_28_x86_64"]:
            self.assertTrue(any(w["url"].endswith(platform + ".whl") for w in torch["wheels"]))

    def test_invalid_id_fails_before_install_or_loading_a_checkpoint(self):
        for value in ("", "../old", "x" * 61, "--port=1"):
            with self.assertRaises(ValueError):
                launcher.launch(value)
            with self.assertRaises(ValueError):
                adapter.serve(value)

    def test_extra_checkpoint_files_and_replaced_profiles_fail_before_download(self):
        with TemporaryDirectory() as temp:
            models = Path(temp, "models")
            profile, folder = adapter.checkpoint(models=models)
            folder.mkdir(parents=True)
            (folder / "unlisted.py").touch()
            with self.assertRaisesRegex(ValueError, "Unexpected checkpoint"):
                adapter.checkpoint(models=models)
            profile["files"]["model.safetensors"] = "0" * 64
            changed = Path(temp, "changed.json")
            changed.write_text(json.dumps(profile), encoding="utf8")
            with self.assertRaisesRegex(ValueError, "frozen transfer plan"):
                adapter.checkpoint(changed, models)

    def test_environment_does_not_use_gpu_or_import_packages_from_user_path(self):
        with TemporaryDirectory() as temp:
            path, env = launcher.isolated_env(Path(temp))
            self.assertEqual(path, Path(temp, ".local", "cpu"))
            self.assertEqual(env["UV_PROJECT_ENVIRONMENT"], str(path))
            self.assertEqual(env["CUDA_VISIBLE_DEVICES"], "")
            self.assertEqual(env["HF_HUB_OFFLINE"], "1")
            self.assertNotIn("PYTHONPATH", env)
            self.assertNotIn("VIRTUAL_ENV", env)

    def test_model_defaults_must_not_override_greedy(self):
        def config(**kwargs):
            mode = SimpleNamespace(value="greedy_search")
            return SimpleNamespace(**kwargs, get_generation_mode=lambda: mode)

        def settings(merged):
            model = SimpleNamespace(generation_config=SimpleNamespace(eos_token_id=[2, 3]),
                                    _prepare_generation_config=lambda _: (merged, {}))
            return adapter.generation_settings(SimpleNamespace(GenerationConfig=config),
                                               model, SimpleNamespace(pad_token_id=None), 96)

        merged = config(do_sample=False, num_beams=1, max_new_tokens=96, repetition_penalty=1.0)
        generation, stops, mode = settings(merged)
        self.assertEqual((stops, mode, generation.pad_token_id), ([2, 3], "greedy_search", 2))
        merged.do_sample = True
        with self.assertRaisesRegex(RuntimeError, "overridden"):
            settings(merged)
