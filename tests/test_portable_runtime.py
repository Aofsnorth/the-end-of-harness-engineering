"""Offline tests of the portable server contract. No weights and no inference."""
import copy
import hashlib
import json
from pathlib import Path
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "live"))
from portable_runtime import load_profile, read_object, validate_profile, verify_checkpoint
from portable_serve import validate_request


def fixture(directory):
    folder = directory / ("a" * 40)
    folder.mkdir()
    files = {
        "config.json": b'{"max_position_embeddings": 4096}',
        "tokenizer_config.json": b'{"chat_template": "text fixture"}',
        "tokenizer.json": b"{}",
        "model.safetensors": b"synthetic test bytes, no parameters",
    }
    for name, content in files.items():
        (folder / name).write_bytes(content)
    return dict(model="fixture/example", revision=folder.name, tokenizerRevision=folder.name,
                backend="transformers", context=4096, maxOutput=96, sampling="greedy",
                thinking=False, files={k: hashlib.sha256(v).hexdigest() for k,v in files.items()})


class RuntimeContracts(unittest.TestCase):
    def test_profiles_and_tampering(self):
        for key in ("lfm3", "qwen-coder"):
            profile = load_profile(ROOT / "data" / "profiles" / (key + ".json"))
            validate_profile(profile)
            for invalid in [{"maxOutput": 97}, {"context": 123}, {"backend": "other"},
                            {"thinking": True}, {"model": "../invalid"},
                            {"tokenizerRevision": "x" * 40}, {"sampling": "random"}]:
                with self.assertRaises(ValueError):
                    validate_profile({**profile, **invalid})
        with self.assertRaises(ValueError):
            read_object('{"first":1,"first":2}')

    def test_local_inventory_and_digests(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            profile = fixture(root)
            folder = verify_checkpoint(profile, root)
            injected = copy.deepcopy(profile)
            injected["files"]["../config.json"] = "0" * 64
            with self.assertRaises(ValueError):
                validate_profile(injected)
            (folder / "config.json").write_text("{}", encoding="utf8")
            with self.assertRaisesRegex(ValueError, "Digest"):
                verify_checkpoint(profile, root)
            (folder / "extra.py").write_text("", encoding="utf8")
            with self.assertRaisesRegex(ValueError, "inventory"):
                verify_checkpoint(profile, root)

    def test_text_only_contract(self):
        messages = [{"role": role, "content": "fixture"} for role in ("system", "user")]
        request = {"model": "fixture", "tools": [], "messages": messages}
        self.assertEqual(validate_request(request, "fixture"), messages)
        for invalid in [{"model": "other"}, {"messages": list(reversed(messages))},
                        {"tools": ["read"]}, {"token": "ignored"}, {"messages": []}]:
            with self.assertRaises(ValueError):
                validate_request({**request, **invalid}, "fixture")

    def test_reject_unsupported_models_even_if_hashes_match(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            profile = fixture(root)
            folder = root / profile["revision"]
            for name, value, reason in [
                ("config.json", {"quantization_config": {}}, "unquantized"),
                ("config.json", {"is_encoder_decoder": True}, "decoder-only"),
                ("config.json", {"max_position_embeddings": 1024}, "context"),
                ("tokenizer_config.json", {}, "chat template"),
            ]:
                with self.subTest(reason=reason):
                    path = folder / name
                    original = path.read_bytes()
                    changed = copy.deepcopy(profile)
                    content = json.dumps(value).encode()
                    changed["files"][name] = hashlib.sha256(content).hexdigest()
                    path.write_bytes(content)
                    try:
                        with self.assertRaisesRegex(ValueError, reason):
                            verify_checkpoint(changed, root)
                    finally:
                        path.write_bytes(original)

    def test_shard_inventory_must_agree_with_index(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            profile = fixture(root)
            folder = root / profile["revision"]
            shard = "model-00001-of-00001.safetensors"
            (folder / "model.safetensors").rename(folder / shard)
            hashes = profile["files"]
            hashes[shard] = hashes.pop("model.safetensors")
            index = folder / "model.safetensors.index.json"
            for target in (shard, "../other.safetensors"):
                content = json.dumps({"weight_map": {"test": target}}).encode()
                index.write_bytes(content)
                hashes[index.name] = hashlib.sha256(content).hexdigest()
                if target == shard:
                    self.assertEqual(verify_checkpoint(profile, root), folder)
                else:
                    with self.assertRaisesRegex(ValueError, "shard index"):
                        verify_checkpoint(profile, root)


if __name__ == "__main__":
    unittest.main()
