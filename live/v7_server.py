"""A single pinned runtime backing one V7 controller, over a private loopback port."""
from copy import deepcopy
from hashlib import sha256
from http.server import HTTPServer
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import subprocess
import sys
from threading import Thread

# Inference always runs under -I. Only the repository's reviewed runtime package
# is added, independently of PYTHONPATH and user-site settings.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from v7 import CPU_KEY, ROOT, check_args, profile_for
from audit_prompts import reference_system
from portable_runtime import PortableRuntime
from portable_serve import probe
from v7_http import Handler


def load_runtime(key, profile):
    if key == CPU_KEY:
        # live/cpu.py and live/cpu/serve.py share a basename without a package.
        spec = spec_from_file_location("teohe_cpu_runtime", ROOT / "live/cpu/serve.py")
        module = module_from_spec(spec)
        spec.loader.exec_module(module)
        return module.CpuRuntime()
    if key == "nanbeige":
        from nanbeige_runtime import NanbeigeRuntime
        return NanbeigeRuntime()
    return PortableRuntime(profile)


def annotate(runtime, profile, device):
    info = runtime.info
    if (any(info.get(k) != v for k, v in profile.items()) or info.get("toolExecution") is not False
            or info.get("concurrency") != 1 or str(runtime.model.device) != device):
        raise RuntimeError("Loaded runtime differs from its text-only profile")
    effective, _ = runtime.model._prepare_generation_config(deepcopy(runtime.generation))
    mode = effective.get_generation_mode().value
    if (mode != "greedy_search" or effective.do_sample is not False or effective.num_beams != 1
            or effective.max_new_tokens != info["maxOutput"] or effective.repetition_penalty != 1.0):
        raise RuntimeError("Effective generation changed")
    template = runtime.tokenizer.get_chat_template()
    if not isinstance(template, str) or not template.strip():
        raise RuntimeError("No chat template")
    info.update(device=device, effectiveMode=mode, templateSha256=sha256(template.encode()).hexdigest())
    info["probe"] = probe(runtime)
    if not info["probe"]["valid"]:
        raise RuntimeError("Empty text probe")


def controller(runtime, key, run_id, config):
    with HTTPServer(("127.0.0.1", 0), Handler) as server:
        server.runtime = runtime
        server.system = reference_system(runtime.info["model"])
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            command = ["node", "scripts/v7.mts", "run", key, run_id, str(server.server_port),
                       "--config", config]
            return subprocess.run(command, cwd=ROOT, check=False).returncode
        finally:
            server.shutdown()
            worker.join()


def serve(key, run_id, config):
    check_args(key, run_id, config)
    profile = profile_for(key)
    runtime = load_runtime(key, profile)
    annotate(runtime, profile, "cpu" if key == CPU_KEY else "cuda:0")
    print("V7 text probe OK", runtime.info["model"], flush=True)
    return controller(runtime, key, run_id, config)


if __name__ == "__main__":
    raise SystemExit(serve(*sys.argv[1:]))
