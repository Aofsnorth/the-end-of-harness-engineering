import { readFileSync, writeFileSync, existsSync, appendFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { address, paths, requestPi, smoke } from './pi.mts';
import { arms, executeTrial, rescore, summary } from './experiment.mts';
import { tasks, prompt, feedback, verify, shouldRetry } from './tasks.mts';
const [command, ...argv] = process.argv.slice(2);
const fingerprint = () =>
  createHash('sha256')
    .update(readFileSync(new URL('./tasks.mts', import.meta.url)))
    .digest('hex');
if (command === 'explain-v6') {
  await (await import('./src/v6/explain.mts')).explainV6(argv);
} else if (command === 'v6') {
  await (await import('./src/v6/study.mts')).study(argv);
} else if (command === 'explain-fresh') {
  await (await import('./src/fresh/explain.mts')).explainArchive(argv);
} else if (command === 'fresh') {
  await (await import('./src/fresh/study.mts')).freshStudy(argv);
} else if (command === 'harness') {
  await (await import('./src/harness/live.mts')).harness(argv);
} else if (command === 'one-shot') {
  await (await import('./src/supplement/one-shot.mts')).oneShot(argv);
} else if (command === 'transfer') {
  await (await import('./src/transfer/study.mts')).transferStudy(argv);
} else if (command === 'explain-transfer') {
  await (await import('./src/transfer/explain.mts')).explainArchive(argv);
} else if (command === 'compare') {
  if (argv.length !== 1) throw Error('compare <confirmation.jsonl>');
  const { readConfirmation } = await import('./src/confirmation/study.mts');
  const { compare } = await import('./src/confirmation/compare.mts');
  const { confirmationReport } = await import('./src/confirmation/report.mts');
  const { stats } = await import('./src/statistics.mts');
  const { rows } = await readConfirmation(argv[0]);
  console.log(confirmationReport(compare(rows), stats(rows)).text);
} else if (command === 'confirm') {
  await (await import('./src/confirmation/study.mts')).confirm(argv);
} else if (command === 'live') {
  await (await import('./src/study.mts')).live(argv);
} else if (command === 'learn') {
  await (await import('./src/learning.mts')).learning(argv);
} else if (command === 'quix') {
  await (await import('./src/quix/index.mts')).quix(argv);
} else if (command === 'audit') {
  const { rows } = await (await import('./src/study.mts')).readArchive(argv[0]);
  console.log('Offline replay OK', rows.length);
} else if (command === 'batch') {
  if (argv.length !== 1) throw Error('batch <file.jsonl>');
  const data = (await import('./src/batch.mts')).readBatch(argv[0]);
  console.log(JSON.stringify(data, null, 2));
} else if (command === 'analyze') {
  await (await import('./src/analysis.mts')).analyze();
} else if (command === 'doctor') {
  const { cli, extension, version } = paths();
  console.log({
    node: process.version,
    pi: version,
    piFound: existsSync(cli),
    solFound: existsSync(extension),
  });
} else if (command === 'smoke') {
  await smoke();
} else if (command === 'demo') {
  console.log('SYNTHETIC FIXTURE | programmed answers, no LLM, no AI benchmark');
  const task = tasks[0];
  console.log(prompt(task));
  const first = 'A',
    reason = feedback(task, first);
  console.log('1. ' + reason);
  if (shouldRetry('teohe', reason, 1, 30000))
    console.log('2. Retry allowed. Scripted choice B. Checks passed:', verify(task, 'B'));
  console.log(
    '3. Same failure with no time left. Retry allowed:',
    shouldRetry('teohe', reason, 1, 0),
  );
} else if (command === 'replay') {
  const lines = readFileSync(argv[0], 'utf8')
    .trim()
    .split(/\r?\n/)
    .map((s) => JSON.parse(s));
  const meta = lines.shift();
  if (meta.schema !== 'TEOHE-1' || meta.taskHash !== fingerprint() || lines.length !== meta.count)
    throw Error('Data tidak lengkap atau versi tugas berbeda.');
  const stats = rescore(lines, meta.repeats);
  console.log('Recomputed decisions from archived choices. Source:', meta.source);
  console.log(JSON.stringify(stats, null, 2));
} else if (command === 'pilot') {
  if (!argv[2]?.startsWith('fixture-')) throw Error('Use live for local inference');
  const [engine, portText, model, out, reps = '1'] = argv;
  const port = Number(portText),
    repeats = Number(reps);
  if (
    !['sglang', 'vllm'].includes(engine) ||
    !model ||
    !out?.endsWith('.jsonl') ||
    !Number.isInteger(repeats) ||
    repeats < 1 ||
    repeats > 10
  )
    throw Error('pilot <sglang|vllm> <port> <model-id> <new.jsonl> [1..10]');
  const ping = await fetch(address(port) + '/models', {
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  });
  const catalog: unknown = await ping.json();
  if (
    !ping.ok ||
    !catalog ||
    typeof catalog !== 'object' ||
    !('data' in catalog) ||
    !Array.isArray(catalog.data) ||
    !catalog.data.some((m: unknown) => !!m && typeof m === 'object' && 'id' in m && m.id === model)
  )
    throw Error('Endpoint tidak menawarkan model yang diminta.');
  const meta = {
    schema: 'TEOHE-1',
    source: model.startsWith('fixture-')
      ? 'SYNTHETIC FIXTURE | no AI model'
      : 'local endpoint, engine declared by operator',
    engine,
    model,
    port,
    repeats,
    count: tasks.length * arms.length * repeats,
    taskHash: fingerprint(),
    started: new Date().toISOString(),
    node: process.version,
    pi: paths().version,
    limitMs: 90000,
    think: 'off requested',
    maxPiTurns: 2,
  };
  writeFileSync(out, JSON.stringify(meta) + '\n', { flag: 'wx' });
  const rows = [];
  for (let rep = 1; rep <= repeats; rep++) {
    for (const [i, task] of tasks.entries()) {
      for (let a = 0; a < arms.length; a++) {
        const arm = arms[(a + i + rep - 1) % arms.length];
        const row = await executeTrial(
          task,
          arm,
          rep,
          meta.limitMs,
          (a, msg, left) => requestPi(a, port, model, msg, left),
          () => performance.now(),
        );
        appendFileSync(out, JSON.stringify(row) + '\n');
        rows.push(row);
        console.log(task.id, arm, rep, row.pass ? 'PASS' : 'FAIL', row.ms + 'ms', row.error || '');
      }
    }
  }
  console.log(JSON.stringify(summary(rows), null, 2));
  if (rows.some((r) => r.error)) process.exitCode = 2;
} else {
  console.log(
    'node cli.mts doctor | demo | smoke | live [name repeats arms tasks port] | audit <file.jsonl> | transfer | confirm | compare <confirmation.jsonl> | batch <file.jsonl> | analyze | learn | quix | replay <legacy.jsonl>',
  );
  if (command) process.exitCode = 1;
}
