import { readFileSync } from 'node:fs';
import { address } from '../pi.mts';
import { parseReply } from './api/gateway.mts';
import { count, record } from './bridge.mts';
import { sha, fileHash } from './manifest.mts';
import { locked, clients, core, type Study } from './v8/design.mts';
import type { Complete, Receipt } from './v8/provider.mts';
import { summarize } from './v8/study.mts';
import type { Row } from './v8/trial.mts';

const config = 'data/dory/study.json';
export const profile = JSON.parse(readFileSync(config, 'utf8'));
export const digestPath = 'data/dory/study.sha256';

export function design() {
  const base = locked();
  const { model, maxCallsPerModel, maxTokensPerModel } = profile;
  if (
    profile.schema !== 'TEOHE-dory-1' ||
    profile.cache !== 'per_loop' ||
    profile.thinking !== false ||
    profile.cachePrompt !== false ||
    profile.maxOutput !== base.maxOutput ||
    profile.temperature !== base.temperature ||
    profile.context !== base.limits.context ||
    maxCallsPerModel !== base.order.length * base.limits.calls ||
    maxTokensPerModel !== maxCallsPerModel * base.limits.context
  )
    throw Error('dory-budget');
  const sources = { ...base.sources };
  for (const path of [
    config,
    'src/dory.mts',
    'scripts/dory.mts',
    'scripts/run_dory.py',
    'scripts/build_dory.py',
    'data/harness-plan.json',
  ])
    sources[path] = fileHash(path);
  return { ...base, models: [model], maxCallsPerModel, maxTokensPerModel, sources };
}

export function protocol(plan: Study) {
  const digest = sha(JSON.stringify(plan));
  if (readFileSync(digestPath, 'utf8').trim() !== digest) throw Error('changed-dory-protocol');
  return digest;
}

export function validateRuntime(runtime: unknown, k: number) {
  if (
    !profile.loops.includes(k) ||
    !record(runtime) ||
    runtime.weights !== profile.weights ||
    runtime.source !== profile.source ||
    runtime.revision !== profile.revision ||
    runtime.loops !== k ||
    runtime.cache !== profile.cache ||
    runtime.layers !== 28 + 24 * k ||
    typeof runtime.binary !== 'string' ||
    !/^[a-f0-9]{64}$/.test(runtime.binary) ||
    typeof runtime.device !== 'string' ||
    !runtime.device.trim() ||
    !count(runtime.offloaded) ||
    (runtime.device === 'cpu' ? runtime.offloaded !== 0 : runtime.offloaded === 0)
  )
    throw Error('dory-runtime');
}

export function completion(plan: Study, port: number): Complete {
  const url = address(port) + '/chat/completions';
  let calls = 0;
  // The frozen study allocates the full context for every possible call, including failures.
  return async (system, prompt, signal) => {
    const receipt: Receipt = { systemHash: sha(system), systemChars: system.length, sent: false };
    if (signal.aborted || calls >= plan.maxCallsPerModel)
      return { ...receipt, error: signal.aborted ? 'timeout' : 'study-limit' };
    calls++;
    receipt.sent = true;
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        redirect: 'error',
        signal,
        body: JSON.stringify({
          model: profile.model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: prompt },
          ],
          max_tokens: plan.maxOutput,
          temperature: plan.temperature,
          stream: false,
          cache_prompt: profile.cachePrompt,
          chat_template_kwargs: { enable_thinking: profile.thinking },
          seed: plan.seed,
        }),
      });
      if (!response.ok) return { ...receipt, error: 'http-' + response.status };
      const raw = await response.json();
      const reply = parseReply(raw);
      receipt.reply = reply;
      if (reply.model !== profile.model) receipt.error = 'model-mismatch';
      else if (reply.input + reply.output > plan.limits.context || reply.output > plan.maxOutput)
        receipt.error = 'context-limit';
      else if (raw.choices[0].message.reasoning_content || raw.choices[0].message.reasoning)
        receipt.error = 'unexpected-thinking';
      return receipt;
    } catch {
      return { ...receipt, error: signal.aborted ? 'timeout' : 'unverified-response' };
    }
  };
}

export function totals(rows: Row[], plan: Study, setup: number) {
  const shared = rows.filter((row) => plan.shared.includes(row.task));
  return {
    kind: 'summary',
    core: summarize(rows, core, setup),
    matched: summarize(shared, [...core, ...clients], setup),
  };
}
