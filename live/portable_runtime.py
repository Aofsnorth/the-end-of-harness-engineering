"""Offline, profile-bound Transformers inference. Validation needs only the standard library."""
import hashlib
import json
import os
from pathlib import Path
import platform
import re
import time

from checkpoint import FILES, MODEL, REV

MODELS = Path(__file__).resolve().parents[1] / ".local" / "models"
SEED = 1729
CORE = {"config.json", "tokenizer_config.json", "tokenizer.json"}
OPTIONAL = {"LICENSE", "chat_template.jinja", "generation_config.json", "special_tokens_map.json",
            "vocab.json", "merges.txt", "added_tokens.json"}
SINGLE = "model.safetensors"
INDEX = "model.safetensors.index.json"


def _unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate JSON key")
        result[key] = value
    return result


def read_object(data):
    value = json.loads(data, object_pairs_hook=_unique)
    if not isinstance(value, dict):
        raise ValueError("Expected JSON object")
    return value


def load_profile(path):
    return read_object(Path(path).read_text(encoding="utf-8-sig"))


def validate_profile(profile):
    fields = {"model", "revision", "tokenizerRevision", "backend", "context", "maxOutput",
              "sampling", "thinking", "files"}
    if not isinstance(profile, dict) or set(profile) != fields:
        raise ValueError("Unexpected profile fields")
    name, rev, files = profile["model"], profile["revision"], profile["files"]
    segment = r"[A-Za-z0-9][A-Za-z0-9_.-]{0,95}"
    if (not isinstance(name, str) or not re.fullmatch(segment + "/" + segment, name)
            or ".." in name or not isinstance(rev, str) or not re.fullmatch("[0-9a-f]{40}", rev)
            or rev != profile["tokenizerRevision"]):
        raise ValueError("Invalid identity or mismatched revision")
    if (profile["backend"] != "transformers" or profile["sampling"] != "greedy"
            or profile["thinking"] is not False or type(profile["context"]) is not int
            or profile["context"] != 4096 or type(profile["maxOutput"]) is not int
            or not 1 <= profile["maxOutput"] <= 96):
        raise ValueError("Unsupported generation profile")
    if not isinstance(files, dict) or not CORE.issubset(files):
        raise ValueError("Incomplete checkpoint inventory")
    if not all(isinstance(digest, str) and re.fullmatch("[0-9a-f]{64}", digest)
               for digest in files.values()):
        raise ValueError("Invalid file digest")
    weights = files.keys() - CORE - OPTIONAL
    if weights != {SINGLE} and not (
            INDEX in weights and len(weights) > 1 and
            all(re.fullmatch(r"model-[0-9]{5}-of-[0-9]{5}\.safetensors", k)
                for k in weights - {INDEX})):
        raise ValueError("Use only local safetensors and approved filenames")
    # A known checkpoint cannot be relabelled as another model or a different revision.
    if rev == REV or files.get(SINGLE) == FILES[SINGLE]:
        if name != MODEL or rev != REV or files != FILES:
            raise ValueError("Inconsistent pinned checkpoint")


def _link(path):
    return path.is_symlink() or (hasattr(path, "is_junction") and path.is_junction())


def verify_checkpoint(profile, models=MODELS):
    validate_profile(profile)
    folder = models / profile["revision"]
    if any(_link(p) for p in (models.parent, models, folder)) or not folder.is_dir():
        raise ValueError("Missing or redirected checkpoint directory")
    files = profile["files"]
    if {p.name for p in folder.iterdir()} != set(files):
        raise ValueError("Checkpoint inventory mismatch")
    for name, expected in files.items():
        path = folder / name
        if _link(path) or not path.is_file():
            raise ValueError("Unexpected checkpoint link or directory")
        with path.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != expected:
                raise ValueError("Digest mismatch: " + name)
    if INDEX in files:
        mapping = load_profile(folder / INDEX).get("weight_map")
        shards = files.keys() - CORE - OPTIONAL - {INDEX}
        if (not isinstance(mapping, dict) or not all(isinstance(v, str) for v in mapping.values())
                or set(mapping.values()) != shards):
            raise ValueError("Invalid shard index")
    config = load_profile(folder / "config.json")
    if config.get("quantization_config") is not None or config.get("is_encoder_decoder"):
        raise ValueError("Require unquantized decoder-only checkpoint")
    if config.get("max_position_embeddings", 0) < profile["context"]:
        raise ValueError("Insufficient model context")
    tokenizer = load_profile(folder / "tokenizer_config.json")
    if "chat_template.jinja" not in files and not tokenizer.get("chat_template"):
        raise ValueError("Missing chat template")
    return folder


class PortableRuntime:
    """One causal language model per process, with no execution of generated code."""

    def __init__(self, profile):
        folder = verify_checkpoint(profile)
        os.environ.update(HF_HUB_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1", USE_HUB_KERNELS="0")
        import torch
        import transformers
        self.torch = torch
        torch.manual_seed(SEED)
        common = dict(local_files_only=True, trust_remote_code=False)
        self.tokenizer = transformers.AutoTokenizer.from_pretrained(folder, **common)
        self.model = transformers.AutoModelForCausalLM.from_pretrained(
            folder, **common, dtype=torch.bfloat16, device_map="cuda:0", use_safetensors=True).eval()
        eos = self.model.generation_config.eos_token_id
        if eos is None:
            eos = self.tokenizer.eos_token_id
        self.stops = [eos] if isinstance(eos, int) else eos
        if not self.stops or not all(type(t) is int and t >= 0 for t in self.stops):
            raise ValueError("Missing EOS tokens")
        pad = self.tokenizer.pad_token_id
        self.generation = transformers.GenerationConfig(
            do_sample=False, num_beams=1, max_new_tokens=profile["maxOutput"], repetition_penalty=1.0,
            use_cache=True, eos_token_id=eos, pad_token_id=self.stops[0] if pad is None else pad)
        self.info = dict(profile, transformers=transformers.__version__, torch=torch.__version__,
                         python=platform.python_version(), hardware=torch.cuda.get_device_name(),
                         cuda=torch.version.cuda, format="safetensors BF16", seed=SEED, concurrency=1,
                         attention=self.model.config._attn_implementation, repetitionPenalty=1.0,
                         cache="KV within request only", toolExecution=False, eosTokenIds=self.stops)

    def infer(self, messages):
        from runtime import Timing
        start = time.perf_counter()
        tok, torch = self.tokenizer, self.torch
        rendered = tok.apply_chat_template(messages, tokenize=False, add_generation_prompt=True,
                                           enable_thinking=False)
        inputs = tok(rendered, add_special_tokens=False, return_tensors="pt")
        size = inputs.input_ids.shape[1]
        if not 0 < size <= self.info["context"] - self.info["maxOutput"]:
            raise ValueError("Context limit")
        with torch.inference_mode():
            torch.cuda.reset_peak_memory_stats()
            timing = Timing()
            ids = self.model.generate(**inputs.to("cuda:0"), generation_config=self.generation,
                                      streamer=timing)[0, size:].tolist()
        end = time.perf_counter()
        if not ids or timing.first is None:
            raise RuntimeError("Missing generated token or timestamp")
        return dict(text=tok.decode(ids, skip_special_tokens=True), input=size, output=len(ids),
                    rendered=rendered, toolDelta=0, cacheRead=0, outputIds=ids,
                    systemStandalone=len(tok.encode(messages[0]["content"], add_special_tokens=False)),
                    ttftMs=round((timing.first-start)*1000, 3),
                    decodeMs=round((end-timing.first)*1000, 3),
                    inferenceMs=round((end-start)*1000, 3),
                    peakBytes=torch.cuda.max_memory_allocated(), freeBytes=torch.cuda.mem_get_info()[0],
                    finish="stop" if ids[-1] in self.stops else "length")
