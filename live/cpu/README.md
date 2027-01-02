# CPU inference for the V6 demo

English · [Bahasa Indonesia](README.id.md)

The goal is to test the local inference path from scratch on a machine without a GPU.
The main data still come from two GPU blocks. The model, precision, device and
number of tasks here differ, so demonstration results are reported separately.

## Procedure

To test loading and a single real response only, run from the project root.

```sh
pixi install --locked
pixi run --locked python live/cpu.py --probe-only
```

The probe requires an internet connection when the cache is not present. It uses the
[Qwen2.5-Coder-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B-Instruct/tree/ea3f2471cf1b1f0db85067f1ef93848e38e88c25) profile.
See the [profile with SHA-256](../../data/profiles/qwen-coder.json) and
[license](https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B-Instruct/blob/ea3f2471cf1b1f0db85067f1ef93848e38e88c25/LICENSE)
before downloading. The weight file size is 988,097,824 bytes. The tokenizer, Python
and library environment require additional space.

1. The [launcher](../cpu.py) uses Python and uv from Pixi, installing the
   wheels locked in `live/cpu/uv.lock` into `.local/cpu`. The lock covers
   Windows AMD64 and Linux x86_64 with glibc at least 2.28.
   The [PyTorch CPU index](https://docs.astral.sh/uv/guides/integration/pytorch/)
   is used explicitly so CUDA is not a dependency.
2. The [adapter](serve.py) checks the profile against the transfer plan, then
   calls the [downloader](../fetch_profile.py). Files not yet available
   are fetched from the pinned revision. Every file, including cached copies,
   must match the inventory and checksums. If the transfer is interrupted,
   keep the `.partial` file outside the revision folder before trying again.
3. The model is loaded from local safetensors as FP32 on CPU with two
   compute threads. Seed 1729, maximum context 4096 tokens, maximum output
   96 tokens and greedy decoding. Qwen's default configuration enables
   sampling, so the implementation checks the effective configuration after
   merging. Remote model code and Hub network access are disabled.
4. The probe tests for the presence of a text reply. Measurements that pass
   this check still must be evaluated by the evaluator. The `peakBytes` column
   is the peak resident memory of the process since launch. `freeBytes` states
   the estimated host RAM available after inference. Both differ from GPU
   memory metrics. The KV cache is used within a single call only.

Software contract tests can be run without a model with
`pixi run --locked python -B -m unittest discover -s tests -p test_cpu.py`.
Artificial cases in the tests do not produce model capability scores.
