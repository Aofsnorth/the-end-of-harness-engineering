# Direct Pi comparison for Nanbeige4.3-3B

English · [Bahasa Indonesia](nanbeige.md)

> Translation of the checksum-locked protocol record nanbeige.md; the Indonesian original is authoritative.

**Fix made before measurement is valid.** The initial process with plan `6c285a9e357003662ecb38c89455bfaf7276858e54ce265c379e3db243d6aaea` was stopped at 01:54 WIB after the Transformers 4.57.6 log stated that `do_sample` was changed to true. At that time 12 Pi rows and 2 transfer rows had been written. Scores were not opened or selected. Both are stored separately locally and do not meet the greedy requirement. The SHA-256 of the Pi record is `3e5bec840a409a592a3bc03b4da89a9d62c9d1faa97beb8f3222a7bda3619f62` and of the partial transfer log is `a56c8af449bc53a2cca3234684247b5bc975d80cfbe775a8fcf519944398e67d`. In the full repetition, both configuration sources are bound to greedy and the mode after merging must be reported as `greedy_search`. Methods, limits, tasks and grader stay the same. Both blocks start from zero with their own fix plan.

Decision before inference on 30 December 2026 WIB. This is an additional exploratory study. The twelve JavaScript tasks in the [transfer plan](../../data/transfer-plan.json) have already been seen when analyzing LFM3 and Qwen. Testing uses the same v4 strategy, comparators, tests and limits. These results measure transfer to another model on known tasks. The catalog of the two initial profiles is still kept.

## Question

On Nanbeige with one fixed configuration, does v4 pass more tasks than single-call Pi and Retry? Use the difference in the number passing on twelve pairs for each comparator. A claim of exceeding both in the sample requires both differences to be positive. A zero difference is a tie. Also report the format control and search from the initial code without a model. Keep all failures and errors. There is no re-selection of methods after seeing the score.

## Design

1. Load one model and run a short text probe outside the schedule. The first call of each method uses Pi 1.12.0 without extensions or tools. Keep the original template, 4096 context, greedy, 96 token output limit and requests without thinking. All paths share the GPU process. Trial time includes Pi and testing, with initial loading outside task time.
2. The first block runs Pi once per task, in the order of first appearance in the locked schedule. Grade all of its text. There is no revision, cleanup or edit. This is a separate measurement for each task. Block order can affect time due to device warm-up. Do not claim a population time advantage.
3. The second block runs all 48 combinations in the [v4 protocol](transfer.en.md) order. The upper limit per trial is 180 seconds, 16,384 tokens, four calls and 64 candidate checks. Pi deliberately uses only one opportunity. Search alone uses zero calls. Three public examples and eight private cases per task are checked with the same grader.
4. Verify logs and compute results after both blocks finish. Compare the Pi prompt and initial response with the three paths that use a model. Report the number of wins, ties, losses, proportion difference, exploratory bootstrap intervals and two-sided exact p per comparator. Report the actual number of calls, tokens, checks and time. Apply the same statistical rules as the transfer study. There is no claim of confirmatory significance or equality.

## Runtime decision

The [official Nanbeige4.3-3B checkpoint](https://huggingface.co/Nanbeige/Nanbeige4.3-3B/tree/1839e48bbb22c1991b1b7ff53122a26d981fc82d) requires a recurrent Transformer implementation from the publisher. Two BF16 weight files total 8,339,624,728 bytes on disk. At audit time only 6,936 MiB of VRAM was available. The [locked profile](../../data/profiles/nanbeige.json) loads these weights in NF4 with BF16 compute through bitsandbytes. [QLoRA](https://arxiv.org/abs/2305.14314) introduced NF4 and the [bitsandbytes documentation](https://huggingface.co/docs/bitsandbytes/en/installation) lists device support. Here NF4 is used during inference without training or LoRA. Quantization can change outputs. Do not equate these results with the INT4 checkpoint published by Nanbeige or Nanbeige BF16.

Module separation preserves the [common adapter](portable.md). The exception for Python code is isolated in a special loader with a fixed revision and hash. Two official Python modules are statically reviewed and imported locally after verification. Python code still has local process rights. This check does not guarantee the absence of risk. The modules are not downloaded by Transformers during inference. The service does not give the model tools. The SentencePiece tokenizer uses the LlamaTokenizer class in Transformers and does not use llama.cpp.
