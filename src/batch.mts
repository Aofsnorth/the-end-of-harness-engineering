import { readFileSync } from 'node:fs';
import { count, engineInfo, record } from './bridge.mts';
import { sha } from './manifest.mts';

const order = [1, 2, 4, 1, 2, 4, 2, 4, 1, 4, 1, 2];
const validTool =
  /^<tool_call>\s*<function=lookup>\s*<parameter=title>\s*Dune\s*<\/parameter>\s*<\/function>\s*<\/tool_call>$/;
const positive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

export function verifyBatch(text: string) {
  const [header, ...lines] = text.trimEnd().split('\n');
  const meta: unknown = JSON.parse(header);
  if (
    !record(meta) ||
    meta.schema !== 'TEOHE-BATCH-1' ||
    meta.mode !== 'static-identical-inputs' ||
    !count(meta.eos) ||
    typeof meta.inputText !== 'string' ||
    !meta.inputText.includes('Call lookup for the book Dune. Use the tool.') ||
    lines.length !== order.length
  )
    throw Error('Invalid batch header or schedule');
  const engine = engineInfo(meta.engine);
  const eos = meta.eos;
  if (
    !record(engine.probe) ||
    engine.probe.valid !== true ||
    typeof engine.probe.response !== 'string' ||
    !validTool.test(engine.probe.response.trim()) ||
    engine.probe.execution !== false
  )
    throw Error('Invalid batch probe');
  const samples = lines.map((line, index) => {
    const x: unknown = JSON.parse(line);
    const width = order[index];
    if (
      !record(x) ||
      x.block !== Math.floor(index / 3) ||
      x.width !== width ||
      !Array.isArray(x.rows) ||
      x.rows.length !== width ||
      !positive(x.ttftMs) ||
      !positive(x.totalMs) ||
      x.totalMs <= x.ttftMs ||
      !count(x.peakBytes) ||
      !x.peakBytes ||
      !count(x.freeBytes) ||
      !count(x.input) ||
      x.input < 1 ||
      x.input + 96 > 4096
    )
      throw Error('Invalid batch measurement');
    let tokens = 0,
      valid = 0;
    for (const row of x.rows) {
      if (
        !record(row) ||
        typeof row.text !== 'string' ||
        !Array.isArray(row.ids) ||
        !row.ids.every(count) ||
        !row.ids.length ||
        row.ids.length > 96 ||
        row.ids.slice(0, -1).includes(eos) ||
        (row.ids.length !== 96 && row.ids.at(-1) !== eos)
      )
        throw Error('Invalid generated tokens');
      tokens += row.ids.length;
      if (validTool.test(row.text.trim())) valid++;
    }
    return {
      width,
      input: x.input,
      valid,
      tokens,
      total: x.totalMs,
      first: x.ttftMs,
      peak: x.peakBytes,
    };
  });
  if (samples.some((x) => x.input !== samples[0].input)) throw Error('Unequal prompt lengths');
  const groups = [1, 2, 4].map((width) => {
    const group = samples.slice(3).filter((x) => x.width === width);
    const sequences = width * group.length;
    const tokens = sum(group.map((x) => x.tokens));
    const totalMs = sum(group.map((x) => x.total));
    const decodeMs = sum(group.map((x) => x.total - x.first));
    return {
      width,
      sequences,
      valid: sum(group.map((x) => x.valid)),
      tokens,
      totalMs,
      ttftMs: group.map((x) => x.first).sort((a, b) => a - b)[1],
      aggregateTps: (tokens * 1000) / totalMs,
      perStreamDecodeTps: ((tokens - sequences) * 1000) / (width * decodeMs),
      peakBytes: Math.max(...group.map((x) => x.peak)),
    };
  });
  return {
    model: engine.model,
    revision: engine.revision,
    input: samples[0].input,
    groups,
    warmupValid: sum(samples.slice(0, 3).map((x) => x.valid)),
  };
}

export function readBatch(file: string) {
  const text = readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
  if (readFileSync(file + '.sha256', 'utf8').trim() !== sha(text))
    throw Error('Batch checksum mismatch');
  return verifyBatch(text);
}
