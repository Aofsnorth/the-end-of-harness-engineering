"""CPU-only provisioning regressions. No package downloads or model execution."""
import hashlib
import json
from pathlib import Path
from subprocess import CompletedProcess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import replica_setup as setup


class ReplicaSetupTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory(prefix="replica setup ")
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.spec = setup.MODELS[0]
        self.env = self.root / self.spec["env_dir"]
        self.py = setup.env_python(self.spec["env_dir"], self.root)
        self.config = self.env / "pyvenv.cfg"
        for spec in setup.MODELS:
            for relative in (spec["requirements"], spec["profile"]):
                target = self.root / relative
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes((setup.ROOT / relative).read_bytes())
            header = setup.reference_header(spec, setup.ROOT)
            header["pi"]["bundle"] = hashlib.sha256(b"test bundle").hexdigest()
            path = self.root / "data/v6" / (spec["key"] + ".jsonl")
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(header) + "\n", encoding="utf8")
        plan = Path("data/v6/plan.json")
        (self.root / plan).write_bytes((setup.ROOT / plan).read_bytes())

    def make_env(self):
        self.py.parent.mkdir(parents=True)
        self.py.touch()
        self.config.write_text("include-system-site-packages = false\n", encoding="utf8")

    def set_metadata(self, name, version):
        folder = self.env / "Lib/site-packages" / f"{name}-{version}.dist-info"
        folder.mkdir(parents=True)
        (folder / "METADATA").write_text(f"Name: {name}\nVersion: {version}\n", encoding="utf8")

    def test_existing_pi_cli_requires_matching_version_and_bundle(self):
        cli = self.root / setup.PI_CLI_REL
        cli.parent.mkdir(parents=True)
        cli.write_bytes(b"test bundle")
        descriptor = cli.parents[2] / "package.json"
        package = {"name": "@earendil-works/pi-coding-agent", "version": "1.12.0"}
        descriptor.write_text(json.dumps(package), encoding="utf8")
        setup.validate_pi(self.root)
        cli.write_bytes(b"wrong build")
        with self.assertRaisesRegex(RuntimeError, "bundle"):
            setup.ensure_pi_deps(root=self.root)
        self.assertEqual(cli.read_bytes(), b"wrong build")
        cli.write_bytes(b"test bundle")
        descriptor.write_text(json.dumps(dict(package, version="1.11.0")), encoding="utf8")
        with self.assertRaisesRegex(RuntimeError, "version"):
            setup.validate_pi(self.root)

    def test_missing_or_partial_install_never_overwrites_user_files(self):
        with patch.object(setup, "run_step") as run:
            with self.assertRaisesRegex(RuntimeError, "skip-install"):
                setup.ensure_model_env(self.spec, skip_install=True, root=self.root)
            self.env.mkdir(parents=True)
            with self.assertRaisesRegex(RuntimeError, "Incomplete"):
                setup.ensure_model_env(self.spec, root=self.root)
            (self.root / "live/pi/node_modules").mkdir(parents=True)
            with self.assertRaisesRegex(RuntimeError, "Incomplete Pi"):
                setup.ensure_pi_deps(root=self.root)
            run.assert_not_called()

    def test_mismatched_python_and_partial_or_extra_packages_fail_on_reuse(self):
        self.make_env()
        result = CompletedProcess([], 0, stdout="3.12.10\n")
        with patch.object(setup, "run_step", return_value=result), patch.object(
                setup, "find_exe", return_value="uv"):
            with self.assertRaisesRegex(RuntimeError, "Expected Python"):
                setup.ensure_model_env(self.spec, root=self.root)
            result.stdout = setup.INFER_PYTHON_VERSION
            with self.assertRaisesRegex(RuntimeError, "torch"):
                setup.ensure_model_env(self.spec, root=self.root)
            pins = setup.requirements(self.spec, self.root)
            for name, version in pins.items():
                self.set_metadata(name.replace("-", "_"), version)
            self.assertEqual(setup.ensure_model_env(self.spec, root=self.root), self.py)
            self.set_metadata("foreign", "1")
            with self.assertRaisesRegex(RuntimeError, "foreign"):
                setup.ensure_model_env(self.spec, root=self.root)

    def test_install_separates_torch_and_checks_all_pins(self):
        for spec in setup.MODELS:
            with self.subTest(profile=spec["key"]), patch.object(
                    setup, "find_exe", return_value="uv"), patch.object(
                    setup, "run_step") as run, patch.object(setup, "validate_backend") as check:
                setup.ensure_model_env(spec, root=self.root)
                check.assert_called_once_with(spec, self.root)
                venv, cuda, pypi = [call.args[0] for call in run.call_args_list]
                self.assertIn(setup.INFER_PYTHON_VERSION, venv)
                self.assertIn(setup.PYTORCH_CU128_INDEX, cuda)
                self.assertIn("https://pypi.org/simple", pypi)
                for name, version in setup.requirements(spec, self.root).items():
                    target = cuda if name == "torch" else pypi
                    self.assertIn(f"{name}=={version}", target)
                    self.assertIn("--no-deps", target)

    def test_incomplete_download_is_preserved_with_recovery_hint(self):
        revision = json.loads((self.root / self.spec["profile"]).read_text(encoding="utf8"))["revision"]
        partial = self.root / ".local/models" / revision / "model.safetensors.partial"
        partial.parent.mkdir(parents=True)
        partial.write_bytes(b"unfinished")
        with self.assertRaisesRegex(RuntimeError, "partial"):
            setup.ensure_checkpoint(self.py, self.spec, root=self.root)
        self.assertEqual(partial.read_bytes(), b"unfinished")

    def test_wrong_checkpoint_is_rejected_before_downloading(self):
        path = self.root / self.spec["profile"]
        profile = json.loads(path.read_text(encoding="utf8"))
        profile["revision"] = "f" * 40
        path.write_text(json.dumps(profile), encoding="utf8")
        with patch.object(setup, "run_step") as run:
            with self.assertRaisesRegex(ValueError, "profile differs"):
                setup.ensure_checkpoint(self.py, self.spec, root=self.root)
            run.assert_not_called()
