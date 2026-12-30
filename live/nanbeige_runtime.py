"""Nanbeige 4.3 adapter. All experiment arms share this exact loading and decoding path."""
from copy import deepcopy
from importlib.metadata import version
import os
import platform

from nanbeige_checkpoint import checkpoint, model_class, pinned
from portable_runtime import PortableRuntime


def enforce_greedy(model, generation):
    # Transformers 4.57 can silently inherit do_sample=True when a field equals
    # the global default. Bind both sources and check the actual merged mode.
    model.generation_config = deepcopy(generation)
    effective, _ = model._prepare_generation_config(generation)
    if (effective.do_sample is not False or effective.num_beams != 1
            or effective.max_new_tokens != 96 or effective.repetition_penalty != 1.0
            or effective.get_generation_mode().value != "greedy_search"):
        raise RuntimeError("Generation settings overridden by the checkpoint")
    return effective.get_generation_mode().value


class NanbeigeRuntime(PortableRuntime):
    def __init__(self):
        profile = pinned()
        for library in ("torch", "transformers", "bitsandbytes"):
            if version(library) != profile[library]:
                raise ValueError(f"Unexpected version of {library}")
        folder = checkpoint()
        os.environ.update(HF_HUB_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1", USE_HUB_KERNELS="0")
        import torch
        from transformers import AutoTokenizer, BitsAndBytesConfig, GenerationConfig
        from bitsandbytes.nn import Linear4bit
        self.torch = torch
        torch.manual_seed(profile["seed"])
        self.tokenizer = AutoTokenizer.from_pretrained(
            folder, local_files_only=True, trust_remote_code=False, use_fast=False)
        quant = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_compute_dtype=torch.bfloat16,
                                   bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=False)
        model, loading = model_class(folder).from_pretrained(
            folder, local_files_only=True, use_safetensors=True, dtype=torch.bfloat16,
            device_map={"": 0}, attn_implementation="sdpa", quantization_config=quant,
            output_loading_info=True)
        if any(loading.get(k) for k in ("missing_keys", "unexpected_keys", "mismatched_keys",
                                        "error_msgs")):
            raise RuntimeError(f"Unexpected checkpoint mapping: {loading}")
        self.model = model.eval()
        config = self.model.config
        layers = [module for module in model.modules() if isinstance(module, Linear4bit)]
        if (not layers or any(m.weight.quant_type != "nf4" or m.weight.quant_state is None or
                              m.compute_dtype != torch.bfloat16 for m in layers)
                or any(not p.is_cuda for p in model.parameters()) or self.tokenizer.is_fast
                or config._attn_implementation != "sdpa" or config.num_loops != 2
                or config.num_hidden_layers != 22 or config.eos_token_id != self.tokenizer.eos_token_id):
            raise RuntimeError("Unexpected model architecture, tokenizer, placement or quantization")
        self.stops = [config.eos_token_id]
        self.generation = GenerationConfig(
            do_sample=False, num_beams=1, max_new_tokens=profile["maxOutput"], repetition_penalty=1.0,
            use_cache=True, eos_token_id=config.eos_token_id, pad_token_id=config.pad_token_id,
            bos_token_id=config.bos_token_id)
        mode = enforce_greedy(self.model, self.generation)
        self.info = dict(profile, effectiveMode=mode, python=platform.python_version(), hardware=torch.cuda.get_device_name(),
                         cuda=torch.version.cuda, concurrency=1, repetitionPenalty=1.0, toolExecution=False,
                         eosTokenIds=self.stops, cache="KV within request only", linear4bit=len(layers),
                         loops=config.num_loops, layers=config.num_hidden_layers,
                         tokenizer=type(self.tokenizer).__name__, architecture=type(model).__name__)
