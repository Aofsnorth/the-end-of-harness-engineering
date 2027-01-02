"""V8 GPU accounting tests. No checkpoints or live clients required."""
from hashlib import sha256
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import audit_v8_gpu
from audit_v8 import group
from report_v8_gpu import comparison, prepare, results
from reproduce_v8_gpu import restore

ROOT = Path(__file__).resolve().parents[1]


def fixture():
    cfg = json.loads((ROOT / "data/v8/study.json").read_bytes())
    tasks = json.loads((ROOT / "data/v7/pilot.json").read_bytes())["tasks"]
    arms = cfg["core"] + cfg["additional"]
    rows, receipts = [], []
    for task in tasks:
        for arm in arms if task in cfg["sharedTasks"] else cfg["core"]:
            local = arm == "teohe8" and task == cfg["sharedTasks"][0]
            calls = int(not local)
            rows.append(dict(arm=arm, task=task, calls=calls, input=calls * 3, output=calls, ms=10, checks=0,
                             hintCount=0, error=None, **{"pass": True}))
            if calls:
                receipts.append(dict(arm=arm, task=task, input=3, output=1, finish="stop"))
    core = [dict(arm=r["arm"], result=r) for r in rows]
    common = [r for r in core if r["result"]["task"] in cfg["sharedTasks"]]
    return dict(model="LiquidAI/LFM3-1.7B", engine=dict(model="LiquidAI/LFM3-1.7B"), setup=7,
                id="v8gpu-" + "a" * 36, slots=len(rows), taskResults=rows, errors={}, truncated=0,
                calls=len(receipts), replies=len(receipts), observedTokens=4 * len(receipts), receipts=receipts,
                core=[group(core, arm, 7) for arm in cfg["core"]],
                matched=[group(common, arm, 7) for arm in arms],
                pairs={a: dict(wins=0, ties=8, losses=0, exact=None) for a in cfg["core"] if a != "teohe8"})


class V8GpuTests(unittest.TestCase):
    def test_restore_only_verified_missing_logs(self):
        with TemporaryDirectory() as temp:
            root = Path(temp)
            (root / "data/v8").mkdir(parents=True)
            (root / "data/v8/gpu.sha256").write_text("a" * 64)
            (root / "metadata").mkdir()
            bundle = root / "TEOHE-V8-GPU-20270102.zip"
            runs = []
            with ZipFile(bundle, "w") as archive:
                for i, key in enumerate(("lfm3", "nanbeige")):
                    name = "v8gpu-" + str(i) * 36
                    digest = sha256(key.encode()).hexdigest()
                    archive.writestr(name + ".jsonl", key)
                    archive.writestr(name + ".jsonl.sha256", digest + "\n")
                    runs.append(dict(id=name, profile=key, bytes=len(key), sha256=digest))
                archive.writestr("hasil.html", "test")
                archive.writestr("hasil.json", "{}")
            meta = dict(schema="TEOHE-v8-gpu-archive-1", protocol="a" * 64, filename=bundle.name,
                        bytes=bundle.stat().st_size, sha256=sha256(bundle.read_bytes()).hexdigest(), runs=runs)
            (root / "metadata/v8-gpu-sha256.json").write_text(json.dumps(meta))
            bad = root / "bad.zip"
            bad.write_bytes(bundle.read_bytes()[:-1] + b"!")
            with self.assertRaisesRegex(ValueError, "checksum"):
                restore(root, bad)
            self.assertFalse((root / "logs").exists())
            ids = restore(root, bundle)
            self.assertEqual(restore(root), ids)
            path = root / "logs" / (ids[0] + ".jsonl")
            path.write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, "Existing log differs"):
                restore(root, bundle)
            self.assertEqual(path.read_bytes(), b"changed")

    def test_two_panels_share_slots_and_calibration(self):
        run = prepare(fixture())
        self.assertEqual(run["unique"], dict(passed=63, localPass=1, modelPass=62, withModel=62, measuredMs=637))
        self.assertEqual(run["core"][-1]["tokensPerPass"], 28 / 8)
        self.assertEqual(run["matched"][5]["tokens"], 8)
        self.assertIn("without calling a model", comparison(run))
        self.assertIn("tanpa memanggil model", comparison(run, "id"))
        self.assertIn("63 of 63", results([run]))
        self.assertIn("63 dari 63", results([run], "id"))

    def test_moved_receipt_changes_costs_even_if_total_is_unchanged(self):
        run = fixture()
        run["receipts"][0]["arm"] = "pi"
        with self.assertRaisesRegex(ValueError, "receipt mismatch"):
            prepare(run)

    def test_incomplete_run_does_not_get_ranked(self):
        run = fixture()
        run["errors"] = {"http-400": 1}
        run["taskResults"][0].update(error="http-400", **{"pass": False})
        self.assertNotIn("unique", prepare(run))
        output = results([run])
        self.assertIn("Excluded", output)
        self.assertNotIn("Tokens/pass", output)
        indonesian = results([run], "id")
        self.assertIn("Dikecualikan", indonesian)
        self.assertNotIn("Token/lulus", indonesian)

    def test_auxiliary_error_retains_only_descriptive_core(self):
        run = fixture()
        run["errors"] = {"cli-output": 1}
        row = next(r for r in run["taskResults"] if r["arm"] == "claude")
        row.update(error="cli-output", **{"pass": False})
        output = results([prepare(run)])
        self.assertNotIn("unique", run)
        self.assertIn("Core panel only", output)
        self.assertIn("Claude Code on", output)
        self.assertIn("Per-task results", output)
        self.assertNotIn("Eleven configurations", output)
        self.assertNotIn("p value", output)
        indonesian = results([run], "id")
        self.assertIn("Hanya panel inti", indonesian)
        self.assertIn("Claude Code pada", indonesian)
        self.assertIn("Hasil per soal", indonesian)
        self.assertNotIn("Sebelas konfigurasi", indonesian)
        self.assertNotIn("Nilai p", indonesian)

    def test_invalid_checksum_rejected_before_replay(self):
        run = "v8gpu-" + "a" * 36
        with TemporaryDirectory() as temp, patch.object(audit_v8_gpu, "ROOT", Path(temp)), \
                patch.object(audit_v8_gpu, "verify_adapters"), patch("subprocess.run") as replay:
            logs = Path(temp) / "logs"
            logs.mkdir()
            (logs / (run + ".jsonl")).write_bytes(b"changed")
            (logs / (run + ".jsonl.sha256")).write_text(sha256(b"original").hexdigest())
            with self.assertRaisesRegex(ValueError, "Checksum mismatch"):
                audit_v8_gpu.audit(run)
            replay.assert_not_called()
