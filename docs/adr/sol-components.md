# Checking the behavior of the SoL-Pi extension

English · [Bahasa Indonesia](sol-components.id.md)

The sources checked are the [SoL-Pi v1 manuscript](https://arxiv.org/html/2609.20519v1) and the MIT-licensed [NVIDIA code](https://github.com/NVlabs/SoL-Pi/tree/9f549646f846df9a8c51980eaf0a399c31bc58d2). The extension test uses Pi SDK 1.3.0 at the NVIDIA pin. The pilot path uses Pi CLI 1.12.0. This version difference limits the comparison. The two must not share an installation directory.

```powershell
git clone https://github.com/NVlabs/SoL-Pi.git .local/sol-check
git -C .local/sol-check checkout --detach 9f549646f846df9a8c51980eaf0a399c31bc58d2
pixi run npm ci --prefix .local/sol-check --ignore-scripts --no-audit --no-fund
pixi run node --test tests/sol-components.mts
```

The integration test runs the official handlers separately and together in-process with limited read permissions, temporary-directory writes, no network and no process launch. This is an extension behavior test with synthetic fixtures. The probe uses only trusted data and is not given external agent code.

| Mechanism | Evidence to look for |
|---|---|
| Action Fusion | A trusted file change is followed by a check call in one turn. No shell from model output. |
| ObservationPack | Two projections show the original observation. The next one is a stable reference. Recall returns the matching content. |
| Evidence-Preserving Reducer | A quote with valid evidence is accepted. A mismatched quote restores the original log. The model request is a fixture. |
| Online Context Compact | A finished plan triggers the compaction path on constructed context. The test checks the invocation, not the summary quality. |

In the pilot, offering the tool is only valid if the proxy actually receives `obs_recall`. No large tool results are available. Therefore there is no evidence of savings from compaction on this task. The v2 multi-model variant requires approval and separate controls so that companion model costs are not mixed into the main comparison.
