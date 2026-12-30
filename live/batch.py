"""Local static batching probe. No server, no model-generated tool execution."""
import argparse
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import time

from runtime import CONTEXT, OUTPUT, Runtime, Timing, torch, transformers
from serve import probe


SCHEDULE = ((1, 2, 4), (1, 2, 4), (2, 4, 1), (4, 1, 2))
MESSAGE = [{"role": "user", "content": "Call lookup for the book Dune. Use the tool."}]


@torch.inference_mode()
def measure(runtime, text, width):
    tok = runtime.tokenizer
    config = transformers.GenerationConfig(
        do_sample=False, max_new_tokens=OUTPUT, repetition_penalty=1.0,
        use_cache=True, eos_token_id=tok.eos_token_id, pad_token_id=tok.pad_token_id)
    torch.cuda.synchronize()
    torch.cuda.reset_peak_memory_stats()
    timer = Timing()
    inputs = tok([text] * width, add_special_tokens=False, return_tensors="pt").to("cuda:0")
    size = inputs.input_ids.shape[1]
    if size + OUTPUT > CONTEXT:
        raise ValueError("context")
    result = runtime.model.generate(**inputs, generation_config=config, streamer=timer)
    tokens = result[:, size:].tolist()
    torch.cuda.synchronize()
    end = time.perf_counter()
    if timer.first is None or len(tokens) != width:
        raise ValueError("incomplete batch")
    rows = []
    for ids in tokens:
        if tok.eos_token_id in ids:
            ids = ids[:ids.index(tok.eos_token_id) + 1]
        rows.append(dict(ids=ids, text=tok.decode(ids, skip_special_tokens=True)))
    return dict(width=width, rows=rows, input=size, peakBytes=torch.cuda.max_memory_allocated(),
                freeBytes=torch.cuda.mem_get_info()[0], ttftMs=round((timer.first-timer.start)*1000, 3),
                totalMs=round((end-timer.start)*1000, 3))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    name = parser.parse_args().name
    if not re.fullmatch("[a-z0-9-]{1,64}", name):
        parser.error("Use lowercase letters, digits and hyphens")
    path = Path("logs") / (name + ".jsonl")
    path.parent.mkdir(exist_ok=True)
    sidecar = path.with_suffix(".jsonl.sha256")
    if path.exists() or sidecar.exists():
        raise FileExistsError(path)
    runtime = Runtime()
    probe_result = probe(runtime)
    if not probe_result["valid"]:
        raise ValueError("invalid tool probe")
    prompt = runtime.prompt(MESSAGE, [probe_result["schema"]])
    driver = subprocess.check_output(["nvidia-smi", "--query-gpu=driver_version",
                                      "--format=csv,noheader"], text=True).strip()
    sources = {f.name: sha256(f.read_text(encoding="utf8").encode()).hexdigest()
               for f in Path(__file__).parent.glob("*.py")}
    header = dict(schema="TEOHE-BATCH-1", engine={**runtime.info, "probe": probe_result},
                  driver=driver, sources=sources, inputText=prompt, eos=runtime.tokenizer.eos_token_id,
                  started=datetime.now(timezone.utc).isoformat(), mode="static-identical-inputs")
    with path.open("x", encoding="utf8", newline="\n") as stream:
        print(json.dumps(header), file=stream, flush=True)
        for block, order in enumerate(SCHEDULE):
            for width in order:
                row = measure(runtime, prompt, width)
                print(json.dumps(dict(block=block, **row)), file=stream, flush=True)
                print(block, width, row["ttftMs"], row["totalMs"], row["peakBytes"], flush=True)
    with sidecar.open("x", encoding="ascii", newline="\n") as stream:
        print(sha256(path.read_bytes()).hexdigest(), file=stream)


if __name__ == "__main__":
    main()
