"""Local CPU text generation using the same message and usage contract as V6."""
from copy import deepcopy
from http.server import HTTPServer
import json
from pathlib import Path
import platform
import re
import subprocess
import sys
from threading import Thread
import time

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "live"))
from fetch_profile import fetch
from portable_runtime import MODELS, SEED, load_profile, validate_profile
from portable_serve import Handler, probe

PROFILE = ROOT / "data/profiles/qwen-coder.json"
THREADS = 2


def checkpoint(profile_path=PROFILE, models=MODELS):
    profile = load_profile(profile_path)
    validate_profile(profile)
    pinned = load_profile(ROOT / "data/transfer-plan.json")["profiles"]["qwen-coder"]
    if profile != pinned:
        raise ValueError("Qwen profile differs from frozen transfer plan")
    folder = models / profile["revision"]
    if any(p.is_symlink() or p.is_junction() for p in (models.parent, models, folder)):
        raise ValueError("Unexpected model directory")
    if folder.is_dir() and any(p.name not in profile["files"] for p in folder.iterdir()):
        raise ValueError("Unexpected checkpoint file. Move extra or .partial files outside the revision and retry.")
    return profile, folder


def host_memory():
    import psutil
    if sys.platform == "win32":
        peak = psutil.Process().memory_info().peak_wset
    else:
        import resource
        peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss * 1024
    return peak, psutil.virtual_memory().available


def generation_settings(transformers, model, tokenizer, limit):
    eos = model.generation_config.eos_token_id
    if eos is None:
        eos = tokenizer.eos_token_id
    stops = [eos] if isinstance(eos, int) else eos
    if not stops or not all(type(t) is int and t >= 0 for t in stops):
        raise ValueError("Missing EOS token IDs")
    pad = tokenizer.pad_token_id
    config = transformers.GenerationConfig(
        do_sample=False, num_beams=1, max_new_tokens=limit, repetition_penalty=1.0,
        use_cache=True, eos_token_id=eos, pad_token_id=stops[0] if pad is None else pad,
    )
    # Qwen's checkpoint requests sampling. Check the merged configuration actually used.
    model.generation_config = deepcopy(config)
    effective, _ = model._prepare_generation_config(config)
    mode = effective.get_generation_mode().value
    if (mode != "greedy_search" or effective.do_sample is not False or effective.num_beams != 1
            or effective.max_new_tokens != limit or effective.repetition_penalty != 1.0):
        raise RuntimeError("Generation settings overridden by the checkpoint")
    return config, stops, mode


class CpuRuntime:
    def __init__(self):
        profile, folder = checkpoint()
        # The frozen fetcher also verifies every existing file and the complete inventory.
        fetch(PROFILE)
        import torch
        import transformers
        if torch.version.cuda is not None or not torch.__version__.endswith("+cpu"):
            raise RuntimeError("A CPU-only build of torch is required")
        torch.set_num_threads(THREADS)
        torch.set_num_interop_threads(1)
        torch.manual_seed(SEED)
        self.torch = torch
        common = dict(local_files_only=True, trust_remote_code=False)
        self.tokenizer = transformers.AutoTokenizer.from_pretrained(folder, **common)
        self.model = transformers.AutoModelForCausalLM.from_pretrained(
            folder, **common, dtype=torch.float32, use_safetensors=True, attn_implementation="sdpa",
        ).eval()
        if any(p.device.type != "cpu" or p.dtype != torch.float32 for p in self.model.parameters()):
            raise RuntimeError("Unexpected model device or dtype")
        self.generation, self.stops, mode = generation_settings(
            transformers, self.model, self.tokenizer, profile["maxOutput"],
        )
        self.info = dict(
            profile, device="cpu", hardware=platform.processor() or platform.machine(),
            transformers=transformers.__version__, torch=torch.__version__,
            python=platform.python_version(), cuda=None, format="safetensors FP32",
            threads=torch.get_num_threads(), seed=SEED, concurrency=1,
            attention=self.model.config._attn_implementation, repetitionPenalty=1.0,
            cache="KV within request only", toolExecution=False, eosTokenIds=self.stops,
            effectiveMode=mode, memory="peak process RSS and available host RAM",
        )

    def infer(self, messages):
        from runtime import Timing
        start = time.perf_counter()
        tok = self.tokenizer
        rendered = tok.apply_chat_template(messages, tokenize=False, add_generation_prompt=True,
                                           enable_thinking=False)
        inputs = tok(rendered, add_special_tokens=False, return_tensors="pt")
        size = inputs.input_ids.shape[1]
        if not 0 < size <= self.info["context"] - self.info["maxOutput"]:
            raise ValueError("Context limit")
        with self.torch.inference_mode():
            timing = Timing()
            ids = self.model.generate(**inputs, generation_config=self.generation,
                                      streamer=timing)[0, size:].tolist()
        end = time.perf_counter()
        if not ids or timing.first is None or len(ids) > self.info["maxOutput"]:
            raise RuntimeError("Invalid generated token count or timestamp")
        if ids[-1] not in self.stops and len(ids) != self.info["maxOutput"]:
            raise RuntimeError("Unexpected generation stop")
        peak, free = host_memory()
        return dict(
            text=tok.decode(ids, skip_special_tokens=True), input=size, output=len(ids),
            rendered=rendered, toolDelta=0, cacheRead=0, outputIds=ids,
            systemStandalone=len(tok.encode(messages[0]["content"], add_special_tokens=False)),
            ttftMs=round((timing.first-start)*1000, 3), decodeMs=round((end-timing.first)*1000, 3),
            inferenceMs=round((end-start)*1000, 3), peakBytes=peak, freeBytes=free,
            finish="stop" if ids[-1] in self.stops else "length",
        )


def serve(run_id):
    if run_id is not None and not re.fullmatch("[a-z0-9-]{1,60}", run_id):
        raise ValueError("Invalid CPU run ID")
    runtime = CpuRuntime()
    runtime.info["probe"] = probe(runtime)
    if not runtime.info["probe"]["valid"]:
        raise RuntimeError("Empty text probe")
    print(json.dumps(runtime.info), flush=True)
    if run_id is None:
        return 0
    with HTTPServer(("127.0.0.1", 0), Handler) as server:
        server.runtime = runtime
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            command = ["node", "scripts/cpu-study.mts", run_id, str(server.server_port)]
            return subprocess.run(command, cwd=ROOT, check=False).returncode
        finally:
            server.shutdown()
            thread.join()


if __name__ == "__main__":
    raise SystemExit(serve(sys.argv[1] if len(sys.argv) > 1 else None))
