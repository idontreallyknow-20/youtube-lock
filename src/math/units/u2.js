// Unit 2: Polynomial Equations and Inequalities
// Remainder theorem, factor theorem, solving by factoring, families of polynomials,
// polynomial inequalities.

import {
  X, MINUS, poly, linFactor, leadConst, num, paren, fromRoots, evalPoly,
} from '../format.js';

const UNIT = 'u2';

/** Synthetic division of coeffs by (x − r). Returns { quotient, remainder }. */
export function synthetic(coeffs, r) {
  const out = [];
  let acc = 0;
  for (const c of coeffs) {
    acc = acc * r + c;
    out.push(acc);
  }
  return { quotient: out.slice(0, -1), remainder: out[out.length - 1] };
}

/** Sign-chart answer for a·Π(x − r) compared with 0, as a list of interval strings. */
function solveIneq(roots, a, op) {
  const rs = roots.slice().sort((p, q) => p - q);
  const edges = [-Infinity, ...rs, Infinity];
  const parts = [];
  for (let i = 0; i < edges.length - 1; i++) {
    const lo = edges[i];
    const hi = edges[i + 1];
    const test = lo === -Infinity ? hi - 1 : hi === Infinity ? lo + 1 : (lo + hi) / 2;
    const sign = Math.sign(a * rs.reduce((p, r) => p * (test - r), 1));
    if ((op === '>' && sign > 0) || (op === '<' && sign < 0)) parts.push([lo, hi]);
  }
  return parts;
}

function intervalText([lo, hi]) {
  if (lo === -Infinity) return `${X} &lt; ${num(hi)}`;
  if (hi === Infinity) return `${X} &gt; ${num(lo)}`;
  return `${num(lo)} &lt; ${X} &lt; ${num(hi)}`;
}

function unionText(parts) {
  return parts.map(intervalText).join(' or ');
}

export const generators = [
  {
    id: 'u2.remainder',
    unit: UNIT,
    topic: 'Remainder theorem',
    make(rng) {
      const coeffs = [rng.nonZero(-3, 3), rng.int(-6, 6), rng.int(-9, 9), rng.int(-12, 12)];
      if (rng.next() < 0.3) coeffs.unshift(rng.nonZero(-2, 2));
      const b = rng.nonZero(-4, 4);
      const R = evalPoly(coeffs, b);
      return {
        prompt: `<p>Find the remainder when <var>P</var>(${X}) = ${poly(coeffs)} is divided by ${linFactor(b)}.</p>`,
        answer: { type: 'num', value: R },
        solution: `<p>By the remainder theorem the remainder is <var>P</var>(${num(b)}). Substitute ${X} = ${num(b)}:</p><p><var>P</var>(${num(b)}) = ${num(R)}.</p>`,
      };
    },
  },
  {
    id: 'u2.remainder-linear',
    unit: UNIT,
    topic: 'Remainder theorem with ax − b',
    make(rng) {
      const coeffs = [rng.nonZero(-4, 4), rng.int(-5, 5), rng.int(-6, 6), rng.int(-8, 8)];
      const a = rng.pick([2, 3]);
      let b;
      do b = rng.nonZero(-5, 5); while (b % a === 0);
      const x0 = b / a;
      const R = evalPoly(coeffs, x0);
      return {
        prompt: `<p>Find the remainder when <var>P</var>(${X}) = ${poly(coeffs)} is divided by ${linFactor(x0, a)}.</p>`,
        answer: { type: 'num', value: R },
        solution: `<p>The divisor is zero at ${X} = ${num(b)}/${a}, so the remainder is <var>P</var>(${num(x0)}).</p><p><var>P</var>(${num(x0)}) = ${num(R)}. Fractions are fine here; 3/4 or 0.75 both count.</p>`,
      };
    },
  },
  {
    id: 'u2.factor-find-k',
    unit: UNIT,
    topic: 'Factor theorem: find the unknown',
    make(rng) {
      const r = rng.nonZero(-3, 3);
      const k = rng.nonZero(-6, 6);
      const b = rng.int(-8, 8);
      const c = -(r ** 3 + k * r ** 2 + b * r);
      const shown = `${X}<sup>3</sup> + <var>k</var>${X}<sup>2</sup>${b === 0 ? '' : ` ${b < 0 ? MINUS : '+'} ${Math.abs(b) === 1 ? '' : Math.abs(b)}${X}`}${c === 0 ? '' : ` ${c < 0 ? MINUS : '+'} ${Math.abs(c)}`}`;
      return {
        prompt: `<p>${linFactor(r)} is a factor of <var>P</var>(${X}) = ${shown}. Find <var>k</var>.</p>`,
        answer: { type: 'num', value: k },
        solution: `<p>Factor theorem: <var>P</var>(${num(r)}) = 0.</p><p>${paren(r)}<sup>3</sup> + <var>k</var>${paren(r)}<sup>2</sup> + ${paren(b)}${paren(r)} + ${paren(c)} = 0, so ${num(r ** 3 + b * r + c)} + ${num(r ** 2)}<var>k</var> = 0 and <var>k</var> = ${num(k)}.</p>`,
      };
    },
  },
  {
    id: 'u2.solve-cubic',
    unit: UNIT,
    topic: 'Solving polynomial equations by factoring',
    make(rng) {
      const roots = rng.distinct(3, -5, 5);
      const a = rng.pick([1, 1, 1, -1, 2]);
      const coeffs = fromRoots(roots, a);
      // Pick a root the student can find by testing factors of the constant.
      const first = roots.slice().sort((p, q) => Math.abs(p) - Math.abs(q))[0];
      const { quotient } = synthetic(coeffs, first);
      const others = roots.filter((r) => r !== first);
      return {
        prompt: `<p>Solve ${poly(coeffs)} = 0.</p>`,
        answer: { type: 'set', values: roots },
        solution: `<p>Test factors of the constant term. <var>P</var>(${num(first)}) = 0, so ${linFactor(first)} is a factor.</p><p>Divide: ${poly(coeffs)} = ${linFactor(first)}(${poly(quotient)}).</p><p>Factor the quadratic: ${leadConst(a)}${linFactor(others[0])}${linFactor(others[1])}. So ${X} = ${roots.slice().sort((p, q) => p - q).map(num).join(', ')}.</p>`,
      };
    },
  },
  {
    id: 'u2.family',
    unit: UNIT,
    topic: 'Families of polynomials',
    make(rng) {
      const roots = rng.distinct(rng.int(2, 3), -4, 4);
      const a = rng.nonZero(-4, 4);
      let x0;
      do x0 = rng.int(-5, 5); while (roots.includes(x0));
      const prod = roots.reduce((p, r) => p * (x0 - r), 1);
      const y0 = a * prod;
      return {
        prompt: `<p>A polynomial has zeros ${roots.map(num).join(', ')} (each of order 1, degree ${roots.length}) and passes through (${num(x0)}, ${num(y0)}). Find the value of <var>a</var> in <var>y</var> = <var>a</var>${roots.map((r) => linFactor(r)).join('')}.</p>`,
        answer: { type: 'num', value: a },
        solution: `<p>Substitute the point: ${num(y0)} = <var>a</var>${roots.map((r) => `(${num(x0)} ${r > 0 ? MINUS : '+'} ${Math.abs(r)})`).join('')} = ${num(prod)}<var>a</var>.</p><p><var>a</var> = ${num(y0)} ÷ ${paren(prod)} = ${num(a)}.</p>`,
      };
    },
  },
  {
    id: 'u2.inequality',
    unit: UNIT,
    topic: 'Polynomial inequalities',
    make(rng) {
      const roots = rng.distinct(3, -5, 5).sort((p, q) => p - q);
      const a = rng.pick([1, -1]);
      const op = rng.pick(['>', '<']);
      const correct = solveIneq(roots, a, op);
      const flip = solveIneq(roots, a, op === '>' ? '<' : '>');
      const [r1, r2, r3] = roots;
      const pool = [
        unionText(correct),
        unionText(flip),
        unionText([[r1, r2]]),
        unionText([[r3, Infinity]]),
        unionText([[-Infinity, r1]]),
        unionText([[r2, r3]]),
      ];
      const unique = [...new Set(pool)];
      const distractors = rng.shuffle(unique.slice(1)).slice(0, 3);
      const choices = rng.shuffle([unique[0], ...distractors]);
      return {
        prompt: `<p>Solve ${leadConst(a)}${roots.map((r) => linFactor(r)).join('')} ${op === '>' ? '&gt;' : '&lt;'} 0.</p>`,
        answer: { type: 'mc', choices, correct: choices.indexOf(unique[0]) },
        solution: `<p>Zeros at ${roots.map(num).join(', ')} split the number line into four intervals. The leading coefficient is ${a > 0 ? 'positive' : 'negative'} and the degree is 3, so the sign on the far right is ${a > 0 ? 'positive' : 'negative'} and it alternates at each zero (every zero has order 1).</p><p>The function is ${op === '>' ? 'positive' : 'negative'} for ${unionText(correct)}.</p>`,
      };
    },
  },
  {
    id: 'u2.synthetic',
    unit: UNIT,
    topic: 'Long and synthetic division',
    make(rng) {
      const coeffs = [rng.nonZero(-3, 3), rng.int(-6, 6), rng.int(-8, 8), rng.int(-10, 10)];
      const r = rng.nonZero(-3, 3);
      const { quotient, remainder } = synthetic(coeffs, r);
      const which = rng.pick([1, 2]); // ask for the x-term or constant of the quotient
      const label = which === 1 ? `coefficient of ${X} in the quotient` : 'constant term of the quotient';
      return {
        prompt: `<p>Divide ${poly(coeffs)} by ${linFactor(r)}. What is the ${label}?</p>`,
        answer: { type: 'num', value: quotient[which] },
        solution: `<p>Synthetic division with ${num(r)}: bring down ${num(coeffs[0])}, multiply by ${num(r)} and add each column. Bottom row: ${[...quotient, remainder].map(num).join(', ')}.</p><p>Quotient ${poly(quotient)}, remainder ${num(remainder)}. The answer is ${num(quotient[which])}.</p>`,
      };
    },
  },
];

export const UNIT_INFO = { id: UNIT, title: 'Polynomial Equations and Inequalities' };
