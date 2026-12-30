// Only these human-written functions can run. Model text is never evaluated.
type Fix = (x: number, y: number) => number;
export type Task = {
  id: string;
  description: string;
  options: Record<string, [string, Fix]>;
  visible: number[][];
  held: number[][];
};
export const tasks: Task[] = [
  {
    id: 'inventory',
    description:
      'Return the number of items left after removing y from x. Do not allow negative stock. x and y are nonnegative integers.',
    options: {
      A: ['x-y', (x, y) => x - y],
      B: ['Math.max(0,x-y)', (x, y) => Math.max(0, x - y)],
      C: ['Math.abs(x-y)', (x, y) => Math.abs(x - y)],
    },
    visible: [
      [5, 2, 3],
      [1, 3, 0],
    ],
    held: [
      [0, 3, 0],
      [3, 3, 0],
      [10, 4, 6],
    ],
  },
  {
    id: 'pages',
    description:
      'Return the smallest number of pages to fit x items, y items per page. Zero items require zero pages. x >= 0, y > 0. Both are integers.',
    options: {
      A: ['Math.floor(x/y)', (x, y) => Math.floor(x / y)],
      B: ['Math.floor(x/y)+1', (x, y) => Math.floor(x / y) + 1],
      C: ['Math.ceil(x/y)', (x, y) => Math.ceil(x / y)],
    },
    visible: [
      [9, 4, 3],
      [4, 4, 1],
    ],
    held: [
      [0, 5, 0],
      [10, 5, 2],
      [11, 3, 4],
    ],
  },
  {
    id: 'wrap',
    description:
      'Map a possibly negative cyclic index x to the range 0 to y-1 using a step size of one. x is an integer and y is a positive integer.',
    options: {
      A: ['((x%y)+y)%y', (x, y) => ((x % y) + y) % y],
      B: ['x%y', (x, y) => x % y],
      C: ['Math.abs(x)%y', (x, y) => Math.abs(x) % y],
    },
    visible: [
      [-1, 5, 4],
      [6, 5, 1],
    ],
    held: [
      [-8, 3, 1],
      [-12, 4, 0],
      [0, 5, 0],
    ],
  },
];
export const prompt = (t: Task) =>
  [
    t.description,
    'Choose one JavaScript expression. Reply with a single letter A, B or C.',
    ...Object.entries(t.options).map(([id, [s]]) => id + ' = ' + s),
  ].join('\n');
export const parse = (answer: string) =>
  /^[ABC]$/i.test(answer.trim()) ? answer.trim().toUpperCase() : '?';
export function feedback(t: Task, choice: string) {
  if (!Object.hasOwn(t.options, choice)) return 'Invalid answer format. Reply with A, B or C only.';
  const [, f] = t.options[choice];
  for (const [x, y, want] of t.visible)
    if (f(x, y) !== want)
      return (
        'For x=' +
        x +
        ', y=' +
        y +
        ' your choice ' +
        choice +
        ' yielded ' +
        f(x, y) +
        ' but expected ' +
        want +
        '.'
      );
  return '';
}
export function verify(t: Task, choice: string) {
  return (
    feedback(t, choice) === '' &&
    t.held.every(([x, y, want]) => t.options[choice][1](x, y) === want)
  );
}
export function shouldRetry(arm: string, reason: string, turns: number, msLeft: number) {
  return arm === 'teohe' && !!reason && turns === 1 && msLeft > 0;
}
