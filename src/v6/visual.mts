import { fmt } from '../markdown.mts';
import type { summarize } from './stats.mts';
import { arms, type Arm } from './strategy.mts';

type Study = Pick<ReturnType<typeof summarize>, 'groups'> & { name: string };
const measures = [
  ['passed', 'Lulus'],
  ['chargedMsPerPass', 'Detik / solusi'],
  ['tokensPerPass', 'Token / solusi'],
  ['short', 'Lulus dalam 10 dtk dan 512 token'],
] as const;
type Measure = (typeof measures)[number][0];

function bar(value: number | null, max: number, key: Measure, n: number) {
  const width = max && value !== null ? (100 * value) / max : 0;
  const label =
    value === null
      ? 'NA'
      : key === 'chargedMsPerPass'
        ? fmt(value / 1000, 2)
        : key === 'tokensPerPass'
          ? fmt(value, 1)
          : value + '/' + n;
  return (
    '<div class="delivered"><div class="track" aria-hidden="true"><div class="bar" style="width:' +
    width.toFixed(3) +
    '%"></div></div><span>' +
    label +
    '</span></div>'
  );
}
export function chart(studies: Study[], labels: Record<Arm, string>) {
  const runs = ['v6-lfm3', 'v6-nanbeige'].map((name) => {
    const run = studies.find((s) => s.name === name);
    if (!run) throw Error('Missing V6 study');
    return run.groups;
  });
  const buttons = measures
    .map(
      ([id, label], i) =>
        '<input type="radio" name="v6" id="v6-' +
        id +
        '"' +
        (i === 0 ? ' checked' : '') +
        '><label for="v6-' +
        id +
        '">' +
        label +
        '</label>',
    )
    .join('');
  const panels = measures.map(([key, label]) => {
    const groups = runs.flat();
    const max = Math.max(
      ...groups.map((g) => (key === 'passed' || key === 'short' ? g.n : (g[key] ?? 0))),
    );
    const rows = arms.map((arm) => {
      const cells = runs.map((series) => {
        const g = series.find((group) => group.arm === arm);
        if (!g) throw Error('Missing V6 measurement');
        return bar(g[key], max, key, g.n);
      });
      return (
        '<div class="delivery-line ' +
        arm +
        '"><span>' +
        labels[arm] +
        '</span>' +
        cells.join('') +
        '</div>'
      );
    });
    return (
      '<div class="delivery-panel ' +
      key +
      '"><strong>' +
      label +
      '</strong><div class="delivery-line delivery-title"><span>Metode</span><span>LFM3</span><span>Nanbeige</span></div>' +
      rows.join('') +
      '</div>'
    );
  });
  return (
    '<fieldset class="delivery v6chart"><legend>Ongkos dan hasil pada delapan soal yang sama</legend>' +
    buttons +
    panels.join('') +
    '</fieldset>'
  );
}
