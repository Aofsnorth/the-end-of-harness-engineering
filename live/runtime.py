"""Single-stream, local-only inference with the native Transformers implementation."""
import os
os.environ.update(HF_HUB_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1", USE_HUB_KERNELS="0")
import platform
import time
import torch
import transformers
from checkpoint import ROOT, MODEL, REV, FILES, verify

CONTEXT = 4096
OUTPUT = 96
SEED = 1729


class Timing:
    def __init__(self):
        self.first = None
        self.start = time.perf_counter()
        self.prompt = True

    def put(self, _ids):
        if self.prompt:
            self.prompt = False
        elif self.first is None:
            self.first = time.perf_counter()

    def end(self):
        pass


class Runtime:
    def __init__(self):
        verify()
        torch.manual_seed(SEED)
        self.tokenizer = transformers.AutoTokenizer.from_pretrained(
            ROOT, local_files_only=True, trust_remote_code=False)
        self.model = transformers.AutoModelForCausalLM.from_pretrained(
            ROOT, local_files_only=True, dtype=torch.bfloat16, device_map="cuda:0",
            trust_remote_code=False, use_safetensors=True).eval()
        if self.model.config.model_type != "lfm3":
            raise RuntimeError("Unexpected model type")
        self.info = dict(model=MODEL, revision=REV, files=FILES, tokenizerRevision=REV,
                         backend="transformers", transformers=transformers.__version__,
                         torch=torch.__version__, cuda=torch.version.cuda, python=platform.python_version(),
                         hardware=torch.cuda.get_device_name(), attention=self.model.config._attn_implementation,
                         format="safetensors BF16", context=CONTEXT, maxOutput=OUTPUT, concurrency=1,
                         thinking=False, seed=SEED, sampling="greedy", repetitionPenalty=1.0,
                         cache="KV within request only", toolExecution=False)

    def prompt(self, messages, tools):
        return self.tokenizer.apply_chat_template(
            messages, tools=tools or None, enable_thinking=False,
            add_generation_prompt=True, tokenize=False)

    @torch.inference_mode()
    def infer(self, messages, tools):
        start = time.perf_counter()
        tok = self.tokenizer
        full = self.prompt(messages, tools)
        plain = self.prompt(messages, [])
        inputs = tok(full, add_special_tokens=False, return_tensors="pt").to("cuda:0")
        size = inputs.input_ids.shape[1]
        if size + OUTPUT > CONTEXT:
            raise ValueError("context limit")
        config = transformers.GenerationConfig(
            do_sample=False, max_new_tokens=OUTPUT, repetition_penalty=1.0,
            use_cache=True, eos_token_id=tok.eos_token_id, pad_token_id=tok.pad_token_id)
        torch.cuda.reset_peak_memory_stats()
        timing = Timing()
        generated = self.model.generate(**inputs, generation_config=config, streamer=timing)
        output = generated[0, size:].tolist()
        end = time.perf_counter()
        raw = tok.decode(output, skip_special_tokens=True)
        instruction = sum(len(tok.encode(m["content"], add_special_tokens=False))
                          for m in messages if m["role"] == "system")
        return dict(text=raw, input=size, output=len(output), rendered=full,
                    toolDelta=size-len(tok.encode(plain, add_special_tokens=False)),
                    systemStandalone=instruction, outputIds=output, cacheRead=0,
                    ttftMs=round((timing.first-start)*1000, 3) if timing.first else None,
                    decodeMs=round((end-timing.first)*1000, 3) if timing.first else None,
                    inferenceMs=round((end-start)*1000, 3), peakBytes=torch.cuda.max_memory_allocated(),
                    freeBytes=torch.cuda.mem_get_info()[0],
                    finish="stop" if output and output[-1] == tok.eos_token_id else "length")
