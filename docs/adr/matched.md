# Testing the effect of the selected instruction

English · [Bahasa Indonesia](matched.id.md)

The development design was written on 30 December 2026 WIB before the `matched-lfm3` measurement. The choice of three tasks and the instruction grammar were already influenced by the pilot. This test is exploratory. There is no external registration and no access to the final set.

## Question and controls

[Wang et al., sections 3 and 4](https://arxiv.org/html/2607.12227v4) separate the benefit of a harness change from additional computation during testing. In the first pilot, strategies differed in more than one thing. To measure a single effect, two conditions call a worker, a selector and a worker again. Both test the proposal, give the worker the same first answer and development test results when the answer is the same, and accept a revision only if the proposal is valid and the development result changes from fail to pass.

- `templatePlain` forwards the selected instruction only when the first answer fails and the selector sends a valid single digit.
- `shadowPlain` calls the same selector and records the decision. The controller withholds that instruction from the worker. The selection cost is still counted. This control measures the effect of using the instruction, not the efficiency of the cheapest strategy.
- `retryPlain` gives the same revision opportunity and feedback without a selector. It costs two calls. It can use a successful revision without policy validation. This comparison measures the practical total cost.

All use Pi without extensions, LFM3-1.7B BF16, greedy decoding, a 4096 context, a maximum output of 96 per call and the fixed pilot grader. Two blocks each randomize the full combination of three arms and three development tasks using seed 1729. In total there are 18 scheduled trials and up to 48 calls. Failed trials are not replaced.

## Measures

Compute the difference in the private-test pass proportion per task between template and shadow, then average the three differences. Report the number of pairs that actually received a different instruction and whether the initial prompt, proposal and feedback are the same. If the additional sentence is never sent, the score difference cannot test its effect. The number of calls can be the same while the number of tokens and the time differ. Two greedy repeats check stability, without any claim of significance.

```powershell
pixi run live matched-lfm3 2 retryPlain,shadowPlain,templatePlain stock,sheets,cycle 31804
```
