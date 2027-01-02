# AI assistance disclosure

English · [Bahasa Indonesia](AI.id.md)

The owner provides the research question, specifications, the approved architecture, the Council flow, priorities and the initial package. Codex, with the help of parallel agents, reads the materials, traces primary sources, writes code and tasks, runs local commands, analyzes problems, and prepares report and presentation drafts. Experiment outputs come from local LFM3 and Qwen Coder, and local Nanbeige4.3-3B in the supplemental study. The search control without a model only uses program rules. Automated tests with synthetic data are kept separate.

This document does not state that the owner wrote, read, tested or validated the automatically created parts themselves. Before submission, the owner needs to check failure examples, reproduce results, adjust the disclosure to campus rules and fill in official identity details. No independent human evaluation has been reported. As requested by the owner, the local Git history is separated by function. There is no Git contributor attribution to AI or publication by the assistant.

## v5 study

Codex helped design and write the strategies, runner, evaluation, audit, documentation and reports. The creation of the 12 tasks and their grading cases was handled by a separate agent asked to avoid inspecting the strategies. Another agent helped with the Python audit and statistics. This separation does not yet replace independent human review. The tasks and graders of the new study were frozen together with the policy before inference. The submission-limit analysis was designed after the LFM3 process started and before opening the scores. Measurements were run by local software. Validation of the owner's contribution and academic approval are still required.

## V6 study

Codex helped design the protocol, policies, implementation, checks, documentation, local collection and analysis. A separate agent prepared the Phaser and QuixBugs cases and checked the mapping of operations to sources. The developer reviewed the tasks before freezing. This study is exploratory. Task selection and policy design are not fully blind to each other. Four repair operators and the stopping rule were written in advance. Automatic selection only orders operators using old examples.

The main measurement uses a plan frozen before inference. The original-function check was designed after measurement started, locked separately before viewing scores and gives no feedback to the model. Reference expressions in the regression tests check the software. No synthetic answer is counted as a model success. The local commit history preserves the separation between sources, archives and analysis.

## Reproduction and audit

The owner reports other AI assistance on changes to the reproduction flow. Codex helped review that flow, separate archive analysis, the CPU demo and GPU replication, set up the message audit and integrity checks, and update the documentation. The CPU demo plan uses two already known tasks. Keep its results separate from the GPU study. Automated testing and AI agent review do not fulfill the role of a fellow student repeating results independently from the README.

## V7 study

Codex helped review previous changes, design and implement isolation, policy selection, two additional calibration tasks, testing, audit, packaging and documentation. A separate agent helped with literature tracing, the policy controller, backend and review. Automated test data for the mechanisms is not counted as inference results. Measured answers come from the local model. The eight GPU pilot tasks were already observed in V6. Independent audit here means recomputation through a separate implementation. A replication report by another student is still required.

## V8 pilot

Codex helped design and run the pilot, develop CLI adapters, log checks, reports and tests. A separate agent reviewed the comparison limits and how to compute costs. Synthetic data is used to check message formats and log changes. Study results come from local Qwen inference, API responses or candidate search graded without a model. Successes without a model are recorded separately.

The eight tasks come from V6. Design choices were made with knowledge of previous experiments. The CPU repeat was drafted after seeing the pilot's call limits. Both protocols have separate identities. See the [V8 guide](V8.md) for limits on backend identity, cache use, time, task count and cost interpretation.

## Dory2.0 pilot

An AI assistant helped read the paper, connect llama.cpp with the V8 matrix, run measurements, test validation and write the report. The four CUDA runs use the local model and the TEOHE grader. Synthetic connection-test responses are not included in the results. A post-inference audit fixed the combined time calculation so that it includes only one actual calibration per block. See the [study protocol and limits](DORY.md).

## V8 GPU and V9

An AI assistant helped add the V8 path for LFM3 and Nanbeige on the local GPU, re-verify logs without weights, and design V9 as a merge of the V8 mechanisms with the V7 system message. Inference measurements were run by local software on the local model and the API route provided by the owner. The `qd/mmodel_latest` route repeat was run after the first `context-limit` error was seen, and both runs are reported. The gateway's `auto` label does not prove model identity. See the [V8 GPU guide](V8-GPU.md) and [V9 protocol](V9.md).

## English reports

An AI assistant added English as the default version for generated reports and moved the Indonesian templates to `*.id.qmd` files. Report text is translated without changing logs, checksums, protocols, numbers or archive evidence. The language choice is available through the `--lang id` option on report and reproduction scripts.
