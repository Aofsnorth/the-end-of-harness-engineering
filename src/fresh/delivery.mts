import { limits } from '../transfer/trial.mts';
import { arms, type Arm } from './strategy.mts';
import type { FreshRow } from './trial.mts';

// Additional descriptive cuts of the original trajectories. No counterfactual early stopping.
export const scenarios = [
  { id: 'brief', label: '10 dtk · 512 token', ms: 10000, tokens: 512 },
  { id: 'medium', label: '30 dtk · 1.024 token', ms: 30000, tokens: 1024 },
  { id: 'full', label: 'Penuh · 180 dtk', ms: limits.ms, tokens: limits.tokens },
] as const;

type Outcome = Pick<FreshRow['result'], 'error' | 'pass' | 'ms' | 'input' | 'output'>;
type Cut = (typeof scenarios)[number];
export function delivered(r: Outcome, cut: Cut) {
  return (
    r.pass &&
    r.error === null &&
    r.input !== null &&
    r.output !== null &&
    r.ms <= cut.ms &&
    r.input + r.output <= cut.tokens
  );
}

export function deliveries(rows: FreshRow[]) {
  return scenarios.map((scenario) => ({
    ...scenario,
    counts: arms.map((arm) => {
      const sample = rows.filter((r) => r.arm === arm);
      const within = sample.filter((r) => delivered(r.result, scenario)).length;
      if (
        sample.length !== 12 ||
        (scenario.id === 'full' && within !== sample.filter((r) => r.result.pass).length)
      )
        throw Error('Unexpected fresh delivery totals');
      return { arm, within };
    }),
  }));
}
type Series = ReturnType<typeof deliveries>;

function bar(values: Series[number], arm: Arm) {
  const item = values.counts.find((c) => c.arm === arm);
  if (!item) throw Error('Missing delivery count');
  return (
    '<div class="delivered"><div class="track" aria-hidden="true"><div class="bar" style="width:' +
    ((100 * item.within) / 12).toFixed(3) +
    '%"></div></div><span>' +
    item.within +
    '/12</span></div>'
  );
}

export function deliveryChart(series: Record<string, Series>, labels: Record<Arm, string>) {
  const buttons = scenarios.map(
    (cut) =>
      '<input type="radio" name="delivery" id="show-' +
      cut.id +
      '"' +
      (cut.id === 'full' ? ' checked' : '') +
      '><label for="show-' +
      cut.id +
      '">' +
      cut.label +
      '</label>',
  );
  const panels = scenarios.map((cut, i) => {
    const rows = (['pi', 'retry4', 'formatRetry', 'teohe4', 'teohe5', 'searchOnly'] as const).map(
      (arm) =>
        '<div class="delivery-line ' +
        arm +
        '"><span>' +
        labels[arm] +
        '</span>' +
        bar(series.lfm3[i], arm) +
        bar(series.nanbeige[i], arm) +
        '</div>',
    );
    return (
      '<div class="delivery-panel ' +
      cut.id +
      '"><strong>' +
      cut.label +
      '</strong><div class="delivery-line delivery-title"><span>Metode</span><span>LFM3</span>' +
      '<span>Nanbeige</span></div>' +
      rows.join('') +
      '</div>'
    );
  });
  return (
    '<fieldset class="delivery"><legend>Soal yang lulus dalam batas waktu dan token</legend>' +
    buttons.join('') +
    panels.join('') +
    '</fieldset>'
  );
}
