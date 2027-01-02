# Guide to defending the experiment

English · [Bahasa Indonesia](SIDANG.id.md)

## Reproduction in three minutes

Three minutes are enough to show the procedure and check the evidence. Prepare one complete run before the presentation. Show its ID and time. If you rerun in front of the examiners, mention the stage currently running and use earlier labeled results for steps that are not finished.

**0.00–0.30 · Clean copy.** "I start in an empty folder with Git, Pixi and internet. I clone the repository according to the [README](../README.md), then record the revision and make sure the source files have not changed." Show `git rev-parse HEAD` and the empty output of `git status --short`. Match the revision with the one being tested. Do not use an old folder containing models and reports as evidence of a clean clone.

**0.30–1.00 · Commands.** Type from the clone root.

```sh
pixi install --locked
pixi run reproduce
```

"The first command ensures the tool versions match the lock file. The second command recovers the data from the pinned revision, checks checksums, tests the code, processes the archives and runs a local model on CPU." Show one file name and SHA-256 in `metadata/raw-sha256.json`. If a check fails, keep the error and stop drawing conclusions.

**1.00–1.45 · Main results.** "To reproduce the research numbers, the software replays stored answers, checks decisions and grades the results again. Python checks the TypeScript calculations. Quarto builds the tables from the new output." Open `reports/capstone.html`. Match the V6 rows with the `v6-lfm3` and `v6-nanbeige` entries in `data/derived/summary.json`. The archive reference values are 7/8 and 8/8 respectively. GPU times come from the original records. Show one trace with the following command.

```sh
pixi run --locked node cli.mts explain-v6 data/v6/lfm3.jsonl py-search
```

**1.45–2.30 · New inference evidence.** "Qwen2.5-Coder-0.5B-Instruct is downloaded when the weights are not yet available. The program matches the hash, runs the model on CPU and writes a new log. Two development cases and four validation trials select the policy. After that the program tests six strategies on two tasks." Open `reports/v7.html`. Show the ID in `reports/v7.json` and one response in `logs/<id>.jsonl`. Show failed rows too, if any. The number of calls differs from the number of trials because local checks can finish a task earlier. The V6 CPU demo produces 14 separate trials.

**2.30–3.00 · Independent checks.** "Python recomputes costs, pairs and decisions. Node replays every event. Five manipulated copies must be rejected. New inference results can differ, so I record the ID, revision, cost and number of solutions." Show the message `V7 integrity check passed`. As an example of a failed check, changing a score without changing the response makes replay reject that slot. A peer records their own results in the [replication sheet](REPRODUKSI-REKAN.md). The V7 GPU pilot and the replication of 112 V6 trials have [separate commands](V7.md).

## Short narrative

My research question is whether an agent can change its way of working to solve new tasks better once the cost of learning is counted. The same model is run through several strategies. The model proposes a repair, the controller limits resources, and then a separate evaluator grades the answer. Even on simple tasks, some proposals fail the format and must be rejected. This result gives a technical diagnosis of the obstacle before the benefit of evolution can be tested convincingly.

## How to demonstrate it

1. Open `src/problems.mts` on the stock task. Predict the result when the amount withdrawn is greater than the stock. See why the initial formula produces a negative number.
2. Run `pixi run node --test tests/sandbox.test.mts`. Show that an answer that matches the examples can fail on other private cases. A container per case prevents an answer from remembering earlier inputs.
3. Run `pixi run node cli.mts audit data/raw/pilot-lfm3.jsonl`. Open one `policy.evolution.proposal` event and the decision that follows. Connect the unexpected tag with the format error. Explain why removing the wrong part by hand is not valid.
4. Open `reports/index.html` and compare it with `data/derived/trials.csv`. The time of all failures must also be divided by the number of successes. If there are no successes, the per-success value does not exist.
5. Rerun one fresh experiment with the [LIVE](LIVE.md) guide if a GPU is available. Record the ID, a prediction before execution and one failure that you examine yourself.

## Demonstration comparing Pi and TEOHE

```sh
pixi run node cli.mts compare data/raw/confirm-lfm3.jsonl
```

That command replays the tests from the archive, checks the order and computes the tables. Check the number of passes in the per-task table by adding up the rows marked Passed yourself.

**Why still use Pi inside TEOHE?** Pi is the means that connects the worker with the model. This experiment keeps the same means and model, then compares how decisions are made around them. The Pi baseline calls the worker only once without tools. This research does not measure all of Pi's capabilities on real repositories.

**Where does one win come from?** Follow the `dispatch`, `completion` and `check` trace in the archive. If the worker succeeds on the first revision, the selector is not called yet. If it succeeds on the fourth call, check `policy.adaptive.proposal` and `policy.evolution.decision`. Separate the success of the chosen instruction from the use of the fallback rule.

**Why not repeat confirmation until the score looks good?** After seeing the results of one set, the next design can adapt to the quirks of those tasks. The main measurement therefore uses one schedule fixed in advance. All revisions to improve the method take place in the development part. A set that has already been seen can no longer be independent evidence for later revisions.

**What does a tie mean?** Two methods can both succeed or both fail. Report raw scores and the pairs that differ. Twelve constructed tasks with similar input types are not enough to claim general equivalence.

## Questions worth practicing

**Does the title mean all the work of designing the harness is gone?** The title states an ambitious question. The policy space, grammar, checkers and protocol are still designed by humans with AI assistance. The pilot only tests part of the automation.

**What is the difference between evolution and retry?** Retry repairs the answer text on the same task. Evolution must produce another rule that can be reused, has a parent, and gives a benefit on separate validation. Recording a change alone does not prove a benefit.

**What does a zero score mean?** No answer meets the whole contract under that condition. The cause can be format, truncated output, formula, time limit or service. Check the trace before interpreting the model's ability.

**Is SoL-Pi proven to be bad?** Short tasks do not trigger savings for long observations. Adding a tool schema changes the context of a small model. This design does not measure the performance of full SoL-Pi on real work.

**Why use Wasm?** Free JavaScript in the host process can access the experiment environment. Here the parser limits what can be written, a separate runtime limits the effects, and the evaluator stays on the host. The risk of runtime or implementation failure remains.

**Do checksums guarantee that the records were created by the model?** Checksums detect changes against the reference. An attacker who replaces the whole file and all hashes at once is not stopped by checksums alone. Independent replication, supervision and archive signing are needed for higher trust.

**How do we know the break-even point?** Study `breakEven`, then calculate again with zero savings. Savings are not proven when quality drops or the cost per success is unavailable.

**What is my personal contribution?** Explain only the decisions, tests and assessments that you really did yourself. Record AI assistance and follow the campus policy. The narrative above is a practice draft, not a statement that you performed the experiments yourself.

**Why is shadow still needed if retry already exists?** Retry is cheap because it does not pay for a selector. Shadow pays for the selector, reads the proposal and runs the same validation as the template. Only the additional instruction is withheld. Compare the two `sheets` records on the first repetition in the [archive](../data/raw/matched-lfm3.jsonl). Identify the text received by the worker and explain why a correct expression followed by an explanation is still rejected.

**Does a batch of four make answers four times faster?** The GPU completes more tokens if four short requests arrive together. In this data the decode rate per user is around 14 tokens per second. Check the [formula and example](adr/batch.md). The quality of task completion must be measured with a separate code evaluator.

## Why compare with Retry?

Run the two examples below from the project root after reproduction. Both check all trials in the archive, then show only one task. Replace `fence` with another ID from the report table. The number at the start of the response line shows the order of worker calls.

```sh
pixi run node cli.mts explain-transfer data/raw/transfer-lfm3.jsonl fence
pixi run node cli.mts explain-transfer data/raw/transfer-qwen-coder.jsonl fence
```

If the model gets an additional chance, it can fix its mistake just by reading the test results. Retry measures how far that simple approach works. In the transfer test, the model starts with one answer. If it fails, the model receives the last answer along with public feedback. It can revise up to three times. When the answer passes the public checks, the process stops. Private tests grade only the final answer.

**Example for practice.** Suppose the model writes `x + y` on the first line and then an explanation on the second line. Retry checks the whole text. Retry + format and v4 can check the first line with fixed rules. If the whole response still fails, v4 tries one change per candidate, for example replacing an operator. All candidates are tested with public examples. If the first candidate that passes turns out to fail the private tests, the trial still counts as a failure. This example is only an illustration. Use the trace from the commands above as evidence during the defense.

**What did the model learn?** The weights do not change. V4 adds a checking and search procedure written by the researcher. A rise in the system score is not enough to prove that the agent can already develop its own strategy.

**Why two models and four methods?** Use the two-model table in the report. Compare v4 with Retry in the same model column. Then compare with formatting alone and no-model search. If no-model search already succeeds often, part of the work can indeed be done with rules. Check the number of candidates, tokens and time as well. The same twelve tasks on two models are still twelve families.

**What is required to use another model?** The strategy receives text through the same function. The adapter checks the identity and tokenizer of each model. Explain the [runtime requirements](adr/portable.md), then show [how to repeat the experiment](LIVE.md). The ability to run a model and success in solving tasks are two different questions.

## When can we say TEOHE outperforms Pi?

Pi is the software that runs the interaction with the model. Here all model-based strategies use Pi as the communication path. The term **single-call Pi** means running Pi without extensions and tools, requesting one answer and then grading it directly. TEOHE changes the process after the model answers. The conclusion applies only to that configuration.

In the v3 comparison, see the Pi block run separately on the old tasks. In the v4 transfer with LFM3 and Qwen, the initial numbers come from re-grading Retry's first answers. For Nanbeige, there is a separate block of 12 Pi calls on the transfer tasks. Check `data/supplement/nanbeige-pi.jsonl` and `data/supplement/nanbeige.jsonl`. Run the commands for the [additional studies](LIVE.md) and then read the win, tie and loss table from the v4 side.

Note three different questions.

1. If Pi fails and Retry passes, is ordinary revision already enough? Check the first turn that passes.
2. If Retry fails and v4 passes, does Retry + format pass too? If yes, the effect of the local edit is not yet visible on that task.
3. If only search succeeds, does the no-model method solve the same task? Check whether the model draft adds anything compared with the initial code.

The success of one method on a sample can be shown by counting. General claims need new tasks, independent replication and uncertainty analysis. NF4 quantization on Nanbeige is also a reason to withhold conclusions about the ability ranking between models.

## Explaining time and cost targets to the examiners

Open the first chart in the report. Choose time, then tokens. Look at the number of passes before reading the bar length. A method that gives up too quickly can record a low total time. Time per success accounts for the time spent on failed answers.

Example from the first Nanbeige block, v4 uses 91.235 seconds for 10 tasks that pass. Time per success becomes 9.12 seconds. Pi uses 48.303 seconds for 6 tasks that pass or 8.05 seconds per success. V4 provides four additional solutions. For this comparator its time per success is still higher. Retry uses 132.921 seconds for six solutions or 22.15 seconds per success. The decision about efficiency depends on the comparator.

**Does using Claude Code mean testing Claude?** All CLIs in the eight-configuration table use Nanbeige. The CLI name marks the program that builds the messages and manages the response. This stage does not call Claude, DeepSeek or MiniMax services. To say that a particular frontier model is cheaper, we would need to test that model and *effort* itself, count input, cache and output prices, and measure adaptation cost.

**What are the fairness limits?** All methods receive the same tasks, model and evaluator. One group sends exactly one request. The other groups may revise and test candidates. Comparisons between groups measure the complete policy including additional chances. The Retry + format control helps separate the benefit of formatting rules from local search. One-call numbers without tools do not represent an agent mode that can open files, run tests or call tools.

**How do we evaluate a stronger model?** Before trying, record a hypothesis and choose repository tasks that have never been used during development. Measure the paired difference on the same budget. If most tasks already pass on the first chance, there is little room to increase the number of passes. Performance on short tasks does not yet answer results on long tasks.

## How to explain the v5 decision

**Why change the order?** If the initial code only needs a one-step change, calling the model four times before trying that repair can waste time. V5 checks the initial code first. If only one candidate passes after all local possibilities are checked, v5 sends it directly. If in doubt, v5 calls Retry + format. All decisions use public tests. Three public examples let the system learn from mistakes without seeing the eight private cases.

**When does it work?** Run `pixi run node cli.mts explain-fresh data/fresh/lfm3.jsonl seat`. For a seat in row x column y, there are x−1 full rows before it. V5 changes x to x−1, then passes all checks without a model call. The token cost on this task is zero. The checking time still counts in the budget.

**Why does it still fail?** Replace `seat` with `snap`. That command shows the v5 formula that uses x+1 for rounding. When x = 8 and y = 5, 8 is 2 away from 10 and 3 away from 5. The formula returns 5. This error passes all three public examples. Do not change the evaluator or add those examples to the prompt to raise the score after the experiment.

**What is sacrificed?** Check `circuit`. The LFM3 draft contains `Math.ceil((x*y)/(x+y))`. V4 can try removing the rounding from the model draft. V5 only runs search on the initial code. It loses the chance to repair that draft. This comparison involves a change in the candidate source and the order. Do not conclude that the order alone causes the difference.

**What is the scientific contribution?** The question tested is when an additional rule pays for its computation cost. Compare v5 with Retry + format to measure the effect of initial checks, with no-model search to assess the role of the model, and with v4 to assess the trade-off between the two designs. Separate the [new-input diagnostics](adr/fresh-challenge.en.md), [cost-bound filtering](adr/fresh-budget.en.md) and [continuation simulation](adr/fresh-residual.md) from the direct comparison. Twelve tasks remain twelve comparison units per model. Results from two models on the same tasks do not make 24 independent families.

## How to explain the V6 decision

**What is tested?** Compare V6 with V4 on the same eight tasks. Does V6 keep passing every task that V4 passed and lower the time and tokens per solution? If one old success is lost, that condition fails even if the total score rises. Additional comparisons include single-call Pi, Retry up to four calls, Retry with formatting, V5 and local V6 without a model.

**Why change the order?** V4 can try repeated revisions before making a simple change itself. V5 prioritizes search but loses the chance to repair the draft. V6 gives an initial quota of 16 candidates on the original code, then alternates between trying changes to the draft and to the initial code. Repeating two drafts and identical feedback stop the model requests. As a consequence V6 can skip a third revision that is actually useful.

**How do we read one task?** Run `pixi run --locked node cli.mts explain-v6 data/v6/lfm3.jsonl py-search`. The binary search has already checked index x. If the target value is greater, x and all earlier indices cannot match. The new start must be x+1. Returning x can repeat the same interval. Skipping two indices can discard the solution. Check the number of calls, verdicts and final answer of each strategy. Distinguish a repair by the model from a success that the local control also achieves.

**Which part changes by itself?** Only the order of the four operators. The parent program uses 36 checks and the proposal 35 on four old tasks, both pass three. In validation, the parent needs one check and the proposal two. The acceptance rule rejects that additional cost. This is an example of a rollback that can be explained from the trace. Developers still design the operators, contract and limits. The model weights stay the same.

**How do we compute the cost?** Add the time of all trials, add the calibration time once for V6 variants, then divide by the number that pass. Do not drop the cost of failures. Tokens cover model input and output. Time on a machine with a local GPU and tokens are not enough to estimate the API bill of another service.

**How far does this test the original code?** The model fills one numeric expression at a known location. The main evaluator uses six development examples and eight private cases per task. [Additional diagnostics](adr/v6-integration.en.md) check the final answer inside the source function with eight other scenarios per task. JavaScript dependencies are limited, Python operations use an arithmetic interpreter, and `FromPercent` only covers the 3/8 fraction. Do not call the result an official QuixBugs score or a complete Phaser repair.

## Owner practice sheet

- Pick one decision, for example discarding a proposal that fails format or adding retry. Write two alternatives, the risk of each and a distinguishing test.
- Write the date and ID of the experiment you rerun, the expected result and the actual result.
- Pick one failed trial. Write the output, the contract part that was violated, the implication for the claim, and one follow-up trial that is still fair.
