export function fmt(value: number | null, digits = 1) {
  if (value === null) return 'NA';
  return value.toFixed(digits).replace('.', ',');
}
export function table(names: string[], values: (string | number)[][]) {
  return [
    '| ' + names.join(' | ') + ' |',
    '|' + names.map(() => '---').join('|') + '|',
    ...values.map((cells) => '| ' + cells.join(' | ') + ' |'),
  ].join('\n');
}
