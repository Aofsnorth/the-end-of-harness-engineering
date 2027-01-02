# Swapping models without changing the strategy

English · [Bahasa Indonesia](portable.id.md)

**Decision 30 December 2026.** Separate the repair policy from weight loading. Earlier experiments bound the LFM3 identity so that the initial archive remains verifiable. To test transfer, keep that path and add a text adapter with an identity determined by the researcher before inference.

## Flow of a single request

1. The [strategy](../../src/transfer/strategies.mts) requests an answer through a provider function. It only sees the task, the answer, the budget and the public checks. The choice of edit operation uses neither the model name nor the task ID.
2. The [adapter](../../src/portable/adapter.mts) asks Pi to send a system message and a user message. It checks the model, the user prompt content and the absence of tools. The working directory location is normalized. Each call accepts only one Pi request on loopback.
3. The [runtime](../../live/portable_runtime.py) uses each model's own tokenizer and conversation template. It reads local files that match the profile's SHA-256 list, rejects remote custom code and loads safetensors weights with Transformers. The old LFM3 identity check prevents known weights from being given another name.
4. The adapter checks the consistency of the Pi text, the server result, the output tokens and the metadata before the answer is used. The researcher can compare prompt text after the template is applied within one model. Token counts from two different tokenizers are not directly comparable.
5. [Replay](../../src/transfer/study.mts) reruns the decisions on recorded responses. It checks the order, identity, usage limits and final answer grading. Device time and GPU responses remain the original measurements. Checksums only detect changes relative to a trusted reference.

## Basis and limits of the decision

[Pairing Matters](https://arxiv.org/abs/2610.32131) motivates checking the interaction between model and strategy. Separating decisions that can change follows [Parnas, 1972](https://doi.org/10.1145/361598.361623). The provider boundary allows the tokenizer and architecture to be replaced without copying retry logic. The cost is two layers of validation and an intentionally narrow protocol. The old path remains usable for reproducing the v3 comparison.

The profiles pin [LFM3](https://huggingface.co/LiquidAI/LFM3-1.7B) and [Qwen Coder](https://huggingface.co/Qwen/Qwen2.5-Coder-0.5B-Instruct). Qwen serves as an additional check with a smaller model from a different family. [Nanbeige INT4](https://huggingface.co/Nanbeige/Nanbeige4.3-3B-INT4) requires separate quantization support and has not been measured. There is no portability claim for all models.

This path requires a causal decoder recognized by the installed Transformers, unquantized weights, a tokenizer and template that accept two roles, a minimum context of 4096, EOS and a CUDA GPU with sufficient BF16 space. Greedy mode asks for thinking to be disabled. The response to that parameter is determined by each template. The probe only tests for the presence of text. This service has not yet tested tool access, general repository editing or other backends.

## Checking and extending

Run `pixi run check` for the Python contract, adapter validation, strategy tests and archive replay. Synthetic-response tests only check the contract. Follow the [live guide](../LIVE.md) for new GPU measurements. Store additional profiles in separate files. If a model or template does not match, stop testing that profile, keep failure notes and develop a separate contract with new tests. Do not replace profiles or records in a study that has been frozen.
