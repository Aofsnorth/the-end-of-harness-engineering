"""Synthetic Dory contracts. No server, CLI, model weights or study logs are needed."""
from copy import deepcopy
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import stat
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import audit_dory
import report_dory
import reproduce_dory
import run_dory


class ArchiveTests(unittest.TestCase):
    def test_archived_inputs_are_verified_before_restore_and_never_overwritten(self):
        with TemporaryDirectory() as base:
            root = Path(base)
            (root / "data/dory").mkdir(parents=True)
            (root / "data/dory/study.sha256").write_text("a" * 64)
            (root / "metadata").mkdir()
            bundle = root / "fixture.zip"
            runs = []
            with ZipFile(bundle, "w") as archive:
                for k in range(1, 5):
                    name = "dory-" + str(k) * 36
                    body = str(k).encode()
                    digest = sha256(body).hexdigest()
                    archive.writestr(name + ".jsonl", body)
                    archive.writestr(name + ".jsonl.sha256", digest + "\n")
                    runs.append(dict(id=name, loops=k, bytes=1, sha256=digest))
            meta = dict(schema="TEOHE-dory-archive-1", protocol="a" * 64, filename=bundle.name,
                        bytes=bundle.stat().st_size, sha256=sha256(bundle.read_bytes()).hexdigest(), runs=runs)
            (root / "metadata/dory-sha256.json").write_text(json.dumps(meta))
            corrupt = root / "corrupt.zip"
            corrupt.write_bytes(bundle.read_bytes()[:-1] + b"x")
            with self.assertRaisesRegex(ValueError, "checksum"):
                reproduce_dory.restore(root, corrupt)
            self.assertFalse((root / "logs").exists())
            ids = reproduce_dory.restore(root, bundle)
            self.assertEqual(ids, reproduce_dory.restore(root))
            path = root / "logs" / (ids[0] + ".jsonl")
            self.assertFalse(path.stat().st_mode & stat.S_IWUSR)
            path.chmod(stat.S_IWUSR | stat.S_IRUSR)
            path.write_bytes(b"z")
            with self.assertRaisesRegex(ValueError, "checksum"):
                reproduce_dory.restore(root, bundle)
            self.assertEqual(path.read_bytes(), b"z")


class RunnerTests(unittest.TestCase):
    def test_cached_weights_must_match_size_and_hash(self):
        path = Mock()
        path.exists.return_value = True
        path.stat.return_value.st_size = run_dory.CFG["bytes"]
        with (patch.object(run_dory, "local_path", return_value=path),
              patch.object(run_dory, "urlopen") as download,
              patch.object(run_dory, "digest", return_value="0" * 64) as digest):
            with self.assertRaises(ValueError):
                run_dory.checkpoint()
            digest.return_value = run_dory.CFG["weights"]
            self.assertIs(run_dory.checkpoint(), path)
            path.stat.return_value.st_size -= 1
            with self.assertRaises(ValueError):
                run_dory.checkpoint()
            download.assert_not_called()

    def test_server_alias_must_match_even_after_http_success(self):
        proc = Mock()
        proc.poll.return_value = None
        response = BytesIO(b'{"data":[{"id":"wrong"}]}')
        response.status = 200
        with patch.object(run_dory, "HTTPConnection") as connection:
            client = connection.return_value
            client.getresponse.return_value = response
            with self.assertRaisesRegex(ValueError, "alias"):
                run_dory.wait_ready(proc, 8080, "fixture")
            client.close.assert_called_once()

    def test_depth_uses_effective_overrides_and_device(self):
        for k, depth in ((1, 52), (2, 76), (3, 100), (4, 124)):
            cpu = ("dory2.num_loops = 4\n"
                   f"Using metadata override 'dory2.num_loops' = {k}\n"
                   "Using metadata override 'dory2.recurrent_kv_cache_mode' = per_loop\n"
                   f"\x1b[32mn_layer\x1b[0m = {depth}\n")
            gpu = cpu + f"offloaded {depth + 1}/{depth + 1} layers to GPU"
            wrapped = cpu.replace(f"Using metadata override 'dory2.num_loops' = {k}",
                                  f"Using metadata override 'dory2.num_loops' = 0.00.797.491 I {k}")
            with self.subTest(k=k):
                self.assertEqual(run_dory.startup(cpu, k, True), (depth, 0))
                self.assertEqual(run_dory.startup(wrapped, k, True), (depth, 0))
                self.assertEqual(run_dory.startup(gpu, k, False), (depth, depth + 1))
                for text, is_cpu in ((gpu, True), (cpu, False), (cpu.replace("per_loop", "last_loop"), True),
                                     (cpu.replace("num_loops'", "unused'"), True),
                                     (cpu.replace(f"= {depth}", f"= {depth}0"), True)):
                    with self.assertRaises(ValueError):
                        run_dory.startup(text, k, is_cpu)


class AuditTests(unittest.TestCase):
    def setUp(self):
        self.cfg = run_dory.CFG
        self.runtime = {key: self.cfg[key] for key in ("weights", "source", "revision", "cache")}
        self.runtime.update(loops=2, layers=76, device="cpu", offloaded=0, binary="a" * 64, args=[
            "--alias", self.cfg["model"], "-ngl", "0", "--threads", str(self.cfg["threads"]),
            "--ctx-size", "4096", "--parallel", "1", "--batch-size", str(self.cfg["batch"]),
            "--ubatch-size", str(self.cfg["batch"]), "--cache-type-k", "f16", "--cache-type-v", "f16",
            "--flash-attn", "on", "--no-context-shift", "--no-cache-prompt", "--jinja", "--reasoning", "off",
            "--load-mode", "none", "--log-colors", "off", "--log-verbosity", "4",
            "--temp", "0", "--override-kv", "dory2.num_loops=int:2,dory2.recurrent_kv_cache_mode=str:per_loop"])
        self.head = dict(loops=2, runtime=self.runtime)

    def test_reject_changed_execution_metadata(self):
        audit_dory.verify_runtime(self.head, self.cfg, [])
        for key, value in (("loops", 3), ("layers", 124), ("weights", "0" * 64), ("source", "0" * 40),
                           ("revision", "0" * 40), ("cache", "last_loop")):
            changed = deepcopy(self.head)
            changed["runtime"][key] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                audit_dory.verify_runtime(changed, self.cfg, [])
        for key, value in (("--reasoning", "on"), ("--temp", "1"), ("--parallel", "2"),
                           ("--ctx-size", "8192"), ("--override-kv", "dory2.num_loops=int:4")):
            changed = deepcopy(self.head)
            args = changed["runtime"]["args"]
            args[args.index(key) + 1] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                audit_dory.verify_runtime(changed, self.cfg, [])

    def test_check_each_receipt_including_exact_budget_boundary(self):
        valid = dict(model=self.cfg["model"], input=4000, output=96)

        def verify(reply):
            receipts = [dict(kind="receipt", data=dict(reply=r)) for r in (valid, reply)]
            audit_dory.verify_runtime(self.head, self.cfg, [dict(events=receipts)])

        verify(valid)
        for change in (dict(model="other"), dict(input=4001), dict(input=10, output=97)):
            with self.subTest(change=change), self.assertRaises(ValueError):
                verify(valid | change)


def example(k):
    """A core arm on eight tasks and one extra CLI on the three shared tasks."""
    output = 4 if k == 1 else 2
    solved = {0, 5} if k == 1 else {1, 4, 5}
    tasks = [dict(arm=arm, task=f"task-{index}", input=10, output=output, calls=1, ms=1,
                  **{"pass": index in solved}) for arm, n in (("direct", 8), ("omp", 3)) for index in range(n)]

    def group(arm, n):
        passed = len(solved.intersection(range(n)))
        return dict(arm=arm, calls=n, tokens=(10 + output) * n, passed=passed, localPass=0,
                    n=n, ms=n, msPerPass=n / passed, tokensPerPass=(10 + output) * n / passed)

    return dict(id=f"fixture-{k}", backend="local", loops=k, calls=11, replies=11, errors={}, slots=11, setup=5,
                observedTokens=11 * (10 + output), truncated=0, protocol="c" * 64, versions={"omp": "1"}, pi="1",
                runtime=dict(source="a" * 40, device="cpu", binary="b" * 64, weights="d" * 64),
                core=[group("direct", 8)], matched=[group("direct", 3), group("omp", 3)], taskResults=tasks)


class ReportTests(unittest.TestCase):
    def test_unique_slots_charge_calibration_once_and_separate_local_passes(self):
        raw = example(2)
        raw["taskResults"][1]["calls"] = 0
        raw["taskResults"][1]["ms"] = 9
        summary = report_dory.prepare(raw)["unique"]
        self.assertEqual(summary, dict(passed=4, modelPass=3, withModel=10, localPass=1, measuredMs=24))

    def test_same_tasks_paired_even_when_log_order_changes(self):
        before, after = example(1), example(4)
        after["taskResults"].reverse()
        pairs = report_dory.compare([report_dory.prepare(before), report_dory.prepare(after)])
        self.assertEqual(len(pairs), 3)
        for pair in pairs:
            core = pair["panel"] == "core"
            self.assertEqual(pair["gained"], ["task-1", "task-4"] if core else ["task-1"])
            self.assertEqual(pair["lost"], ["task-0"])
            self.assertEqual(pair["ties"], 5 if core else 1)
            self.assertEqual(pair["outputChangePct"], -50)
        self.assertEqual(after["core"][0]["outputPerCall"], 2)
        self.assertEqual(after["matched"][0]["input"], 30)

    def test_failed_or_unmeasured_study_is_excluded(self):
        for invalid in (dict(calls=0, replies=0), dict(replies=10), dict(errors={"timeout": 1})):
            run = report_dory.prepare(example(1) | invalid)
            self.assertFalse(run["complete"])
            text = report_dory.results([run], [])
            self.assertIn("Excluded", text)
            self.assertNotIn("Tokens/pass", text)
            indonesian = report_dory.results([run], [], "id")
            self.assertIn("Dikecualikan", indonesian)
            self.assertNotIn("Token/lulus", indonesian)

    def test_incompatible_runs_and_inconsistent_costs_rejected(self):
        before = report_dory.prepare(example(1))
        for target, field in (("runtime", "weights"), ("runtime", "device"), ("runtime", "binary"),
                              ("runtime", "source"), (None, "protocol"), (None, "versions"), (None, "pi")):
            after = report_dory.prepare(example(2))
            metadata = after[target] if target else after
            metadata[field] = "changed"
            with self.subTest(field=field), self.assertRaises(ValueError):
                report_dory.compare([before, after])
        wrong = example(2)
        wrong["matched"][0]["tokens"] += 1
        with self.assertRaisesRegex(ValueError, "Token"):
            report_dory.prepare(wrong)

    def test_no_markup_in_metadata(self):
        for value in ("\n# heading", "<script>", "`code`", "{{< include x >}}"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                report_dory.literal(value)
