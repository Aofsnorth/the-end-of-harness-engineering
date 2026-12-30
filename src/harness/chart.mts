import { fmt } from '../markdown.mts';
import type { Method } from './matrix.mts';
import type { summarize } from './stats.mts';

type Group = ReturnType<typeof summarize>['groups'][number];
type Metric = 'msPerPass' | 'tokensPerPass';

function column(groups: Group[], names: Record<Method, string>, key: Metric) {
  const time = key === 'msPerPass';
  const title = time ? 'Detik per keberhasilan' : 'Token per keberhasilan';
  const maximum = Math.max(1, ...groups.map((g) => g[key] ?? 0));
  return [
    '<div class="metric ' +
      key +
      '"><div class="measure-head"><span>Metode</span><span>' +
      title +
      '</span><span>Lulus</span></div>',
    ...groups.map((g) => {
      const value = g[key];
      const width = ((100 * (value ?? 0)) / maximum).toFixed(3);
      const label = value === null ? 'NA' : fmt(value / (time ? 1000 : 1), time ? 2 : 1);
      return (
        '<div class="measure-row ' +
        g.method +
        '"><span>' +
        names[g.method] +
        '</span><div class="track" aria-hidden="true"><div class="bar" style="width:' +
        width +
        '%"></div></div><span>' +
        label +
        '</span><strong>' +
        g.passed +
        '/' +
        g.n +
        '</strong></div>'
      );
    }),
    '</div>',
  ].join('');
}

export function chart(groups: Group[], names: Record<Method, string>) {
  return [
    '<fieldset class="efficiency"><legend>Pilih ukuran biaya per soal yang lulus</legend>',
    '<input type="radio" name="metric" id="cost-time" checked><label for="cost-time">Waktu</label>',
    '<input type="radio" name="metric" id="cost-tokens"><label for="cost-tokens">Token</label>',
    column(groups, names, 'msPerPass'),
    column(groups, names, 'tokensPerPass'),
    '<small>Batang lebih pendek berarti pemakaian lebih rendah. Kolom kanan menunjukkan kualitas. NA berarti tidak tersedia.</small></fieldset>',
  ].join('');
}
