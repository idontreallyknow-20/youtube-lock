// Shows the correct answer the way a teacher would write it: 5π/6, −√3/2, 3/4, (2, −1/2).

import { num, toFraction } from './format.js';
import { piText, exactText } from './units/u4.js';

export function pretty(v) {
  if (toFraction(v)) return num(v);
  const overPi = toFraction(v / Math.PI);
  if (overPi && overPi.den <= 12) return piText(overPi.num, overPi.den);
  const exact = exactText(v);
  if (exact !== num(v)) return exact;
  return num(Math.round(v * 1000) / 1000);
}

export function answerText(spec) {
  switch (spec.type) {
    case 'num':
      return pretty(spec.value);
    case 'set':
      return spec.values.slice().sort((a, b) => a - b).map(pretty).join(', ');
    case 'point':
      return `(${pretty(spec.value[0])}, ${pretty(spec.value[1])})`;
    case 'mc':
      return spec.choices[spec.correct];
    default:
      return '';
  }
}
