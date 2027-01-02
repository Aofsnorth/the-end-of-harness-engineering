# Measuring GPU capacity separately

English · [Bahasa Indonesia](batch.id.md)

## Decision E2

The 30 December 2026 measurement uses the same model, BF16 weights, tokenizer, template and output limit as the pilot. [NVIDIA, inference metric definitions](https://docs.nvidia.com/nim/benchmarking/llm/metrics) explain the importance of start point, end point, and numerator in token metrics. [HarnessTax](https://arxiv.org/html/2612.05657v1) is the reason for separating the cost of running an agent from the cost of model computation alone.

Here one Transformers call receives a matrix with 1, 2 or 4 copies of the same prompt. The goal is to measure how much text can be processed together. Each row requests a lookup tool XML for the title Dune. The model must pass a format probe before measurement. The program does not execute the tool. Using a single prompt holds length and content variation fixed, but limits generalization to interactive workloads. The pilot HTTP server still serves one request at a time. The concurrency value in the engine header refers to that server. The width column of each measurement shows the physical batch size.

The warm-up order is 1, 2, 4. Three recorded blocks use the orders 1–2–4, 2–4–1 and 4–1–2. Each size occupies the first, second and last position once. All warm-ups are stored and excluded from the statistics. Three repetitions are too few for a stability claim. The convolution implementation used is the PyTorch reference path, as warned during execution.

## Computations that can be checked

- TTFT is the median time from the start of tokenization to the first callback for output token IDs on CPU. This is an internal measurement. HTTP queue time, template construction, weight reading and string decoding are not counted.
- Aggregate rate divides the number of output tokens of all rows, including EOS, by the total batch duration. Duration starts before tokenization and ends after CUDA synchronization and copying the results to CPU.
- Average decode rate per stream divides the number of tokens after the first token by the number of decode seconds multiplied by the batch size. If one row finishes earlier, the remaining shared time is still counted. Padding after EOS is excluded.
- Peak memory is the highest PyTorch tensor allocation. This does not cover all memory used by the operating system.

An example from the archive, three batches of size four produced 216 tokens in 3.973519 seconds, about 54.36 tokens per second in aggregate. The decode rate per stream is about 13.87 tokens per second. The first figure is relevant to shared capacity. The second helps answer how long one user waits for text. Neither measures the time until a code fix passes tests.

## Verification and limits

`live/batch.py` stores token IDs, text, time, order and machine identity. `src/batch.mts` recomputes valid XML from the text and checks EOS, schedule, length, checksum and time. Negative tests are in `tests/batch.test.mts`. The offline analysis does not include a tokenizer to translate IDs back. Backend comparisons, traffic of different lengths, continuous batching and cross-GPU replication have not been run.
