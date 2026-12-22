// Unit 1: Polynomial Functions
// Degree and leading coefficient, end behaviour, turning points, behaviour at zeros,
// intercepts, finite differences, symmetry, transformations, average rate of change.

import {
  X, MINUS, TIMES, poly, linFactor, powFactor, leadConst, num, paren, fromRoots, evalPoly,
} from '../format.js';

const UNIT = 'u1';

// Q1..Q4 language matches Jensen / Nelson: "Q3 to Q1" means falls left, rises right.
const END_BEHAVIOUR = [
  { key: 'Q3-Q1', text: `Q3 to Q1: as ${X} → ${MINUS}∞, <var>y</var> → ${MINUS}∞ and as ${X} → ∞, <var>y</var> → ∞` },
  { key: 'Q2-Q4', text: `Q2 to Q4: as ${X} → ${MINUS}∞, <var>y</var> → ∞ and as ${X} → ∞, <var>y</var> → ${MINUS}∞` },
  { key: 'Q2-Q1', text: `Q2 to Q1: as ${X} → ±∞, <var>y</var> → ∞` },
  { key: 'Q3-Q4', text: `Q3 to Q4: as ${X} → ±∞, <var>y</var> → ${MINUS}∞` },
];

function endKey(degree, lead) {
  if (degree % 2 === 1) return lead > 0 ? 'Q3-Q1' : 'Q2-Q4';
  return lead > 0 ? 'Q2-Q1' : 'Q3-Q4';
}

/** Random standard-form polynomial of the given degree with a few nonzero terms. */
function randomPoly(rng, degree) {
  const coeffs = new Array(degree + 1).fill(0);
  coeffs[0] = rng.nonZero(-5, 5);
  const extra = rng.int(1, Math.min(3, degree));
  for (let k = 0; k < extra; k++) coeffs[rng.int(1, degree)] = rng.int(-9, 9);
  return coeffs;
}

/** Scrambled order so the leading term isn't always written first (a common trap). */
function scrambledPoly(rng, coeffs) {
  const deg = coeffs.length - 1;
  const terms = coeffs
    .map((c, i) => ({ c, p: deg - i }))
    .filter((t) => t.c !== 0);
  const order = rng.next() < 0.5 ? terms : rng.shuffle(terms);
  return order
    .map((t, i) => {
      const abs = Math.abs(t.c);
      const body = t.p === 0 ? num(abs) : (abs === 1 ? '' : num(abs)) + X + (t.p > 1 ? `<sup>${t.p}</sup>` : '');
      if (i === 0) return (t.c < 0 ? MINUS : '') + body;
      return ` ${t.c < 0 ? MINUS : '+'} ${body}`;
    })
    .join('');
}

export const generators = [
  {
    id: 'u1.degree-lead',
    unit: UNIT,
    topic: 'Degree and leading coefficient from factored form',
    make(rng) {
      const a = rng.pick([1, -1, 2, -2, 3, -3]);
      const nFactors = rng.int(2, 3);
      const roots = rng.distinct(nFactors, -6, 6);
      const factors = roots.map((r) => ({
        r,
        b: rng.next() < 0.35 ? rng.pick([2, 3, -1]) : 1,
        m: rng.pick([1, 1, 2, 2, 3]),
      }));
      const degree = factors.reduce((s, f) => s + f.m, 0);
      const lead = factors.reduce((p, f) => p * f.b ** f.m, a);
      const expr = leadConst(a) + factors.map((f) => powFactor(linFactor(f.r, f.b), f.m)).join('');
      const askDegree = rng.next() < 0.5;
      const powers = factors.map((f) => f.m).join(' + ');
      const leadWork = [num(a), ...factors.filter((f) => f.b !== 1).map((f) => `(${num(f.b)})<sup>${f.m}</sup>`)].join(` ${TIMES} `);
      return {
        prompt: `<p>For <var>f</var>(${X}) = ${expr}, what is the ${askDegree ? 'degree' : 'leading coefficient'}?</p>`,
        answer: { type: 'num', value: askDegree ? degree : lead },
        solution: askDegree
          ? `<p>Add the exponents on the ${X} factors: ${powers} = ${degree}.</p>`
          : `<p>Multiply the constant in front by the ${X}-coefficient of each factor, raised to its power: ${leadWork} = ${num(lead)}.</p>`,
      };
    },
  },
  {
    id: 'u1.end-behaviour',
    unit: UNIT,
    topic: 'End behaviour',
    make(rng) {
      const degree = rng.int(2, 6);
      const coeffs = randomPoly(rng, degree);
      const key = endKey(degree, coeffs[0]);
      const choices = END_BEHAVIOUR.map((e) => e.text);
      return {
        prompt: `<p>Describe the end behaviour of <var>f</var>(${X}) = ${scrambledPoly(rng, coeffs)}.</p>`,
        answer: { type: 'mc', choices, correct: END_BEHAVIOUR.findIndex((e) => e.key === key) },
        solution: `<p>The leading term is ${num(coeffs[0])}${X}<sup>${degree}</sup>. Degree ${degree} is ${degree % 2 ? 'odd, so the ends go opposite ways' : 'even, so both ends go the same way'}; the leading coefficient is ${coeffs[0] > 0 ? 'positive' : 'negative'}. That gives ${key.replace('-', ' to ')}.</p>`,
      };
    },
  },
  {
    id: 'u1.turning-points',
    unit: UNIT,
    topic: 'Turning points and number of zeros',
    make(rng) {
      const degree = rng.int(3, 7);
      const coeffs = randomPoly(rng, degree);
      const ask = rng.pick(['maxTurn', 'maxZeros', 'minZeros']);
      const q = {
        maxTurn: ['the maximum number of turning points', degree - 1, `A degree ${degree} polynomial has at most ${degree} ${MINUS} 1 = ${degree - 1} turning points.`],
        maxZeros: [`the maximum number of ${X}-intercepts`, degree, `A degree ${degree} polynomial has at most ${degree} real zeros.`],
        minZeros: [`the minimum number of ${X}-intercepts`, degree % 2, degree % 2
          ? `Odd degree: the ends go opposite ways, so the graph must cross the ${X}-axis at least once.`
          : `Even degree: both ends go the same way, so the graph can miss the ${X}-axis entirely. Minimum 0.`],
      }[ask];
      return {
        prompt: `<p>What is ${q[0]} of <var>f</var>(${X}) = ${scrambledPoly(rng, coeffs)}?</p>`,
        answer: { type: 'num', value: q[1] },
        solution: `<p>${q[2]}</p>`,
      };
    },
  },
  {
    id: 'u1.zero-behaviour',
    unit: UNIT,
    topic: 'Behaviour at a zero (order of the zero)',
    make(rng) {
      const roots = rng.distinct(3, -6, 6);
      const mults = rng.shuffle([1, 2, 3]);
      const a = rng.pick([1, -1, 2, -2, 3]);
      const expr = leadConst(a) + roots.map((r, i) => powFactor(linFactor(r), mults[i])).join('');
      const target = rng.int(0, 2);
      const m = mults[target];
      const choices = [
        'Crosses the axis in a straight line (order 1)',
        'Touches the axis and turns back, like a parabola (order 2)',
        'Flattens out and crosses, like a cubic (order 3)',
        'Has a vertical asymptote there',
      ];
      return {
        prompt: `<p>For <var>f</var>(${X}) = ${expr}, what does the graph do at ${X} = ${num(roots[target])}?</p>`,
        answer: { type: 'mc', choices, correct: m - 1 },
        solution: `<p>The factor ${linFactor(roots[target])} has exponent ${m}, so ${X} = ${num(roots[target])} is a zero of order ${m}. ${[
          'Order 1 zeros cross straight through.',
          'Order 2 zeros bounce: the sign does not change.',
          'Order 3 zeros cross with a flat, S-shaped bend.',
        ][m - 1]} Polynomials never have asymptotes.</p>`,
      };
    },
  },
  {
    id: 'u1.y-intercept',
    unit: UNIT,
    topic: 'Intercepts of a factored polynomial',
    make(rng) {
      let a, roots, mults, value;
      do {
        a = rng.pick([1, -1, 2, -2, 3, -3]);
        roots = rng.distinct(rng.int(2, 3), -5, 5, [0]);
        mults = roots.map(() => rng.pick([1, 1, 2]));
        value = roots.reduce((p, r, i) => p * (-r) ** mults[i], a);
      } while (Math.abs(value) > 400);
      const expr = leadConst(a) + roots.map((r, i) => powFactor(linFactor(r), mults[i])).join('');
      const sub = roots.map((r, i) => powFactor(`(0 ${r > 0 ? MINUS : '+'} ${Math.abs(r)})`, mults[i])).join('');
      return {
        prompt: `<p>Find the <var>y</var>-intercept of <var>f</var>(${X}) = ${expr}.</p>`,
        answer: { type: 'num', value },
        solution: `<p>Set ${X} = 0: <var>f</var>(0) = ${leadConst(a)}${sub} = ${num(value)}.</p>`,
      };
    },
  },
  {
    id: 'u1.finite-differences',
    unit: UNIT,
    topic: 'Finite differences',
    make(rng) {
      const n = rng.int(2, 4);
      const a = rng.nonZero(-5, 5);
      const fact = [1, 1, 2, 6, 24][n];
      const D = a * fact;
      const askLead = rng.next() < 0.6;
      const ord = { 2: 'second', 3: 'third', 4: 'fourth' }[n];
      return askLead
        ? {
            prompt: `<p>A polynomial function has constant ${ord} differences of ${num(D)} (with ${X} going up by 1). What is its leading coefficient?</p>`,
            answer: { type: 'num', value: a },
            solution: `<p>Constant ${ord} differences mean degree ${n}, and the constant difference equals <var>a</var> ${TIMES} ${n}!. So <var>a</var> = ${num(D)} ÷ ${fact} = ${num(a)}.</p>`,
          }
        : {
            prompt: `<p>What are the constant finite differences of <var>f</var>(${X}) = ${poly([a, ...new Array(n).fill(0).map(() => rng.int(-6, 6))])}? (${X} goes up by 1.)</p>`,
            answer: { type: 'num', value: D },
            solution: `<p>Degree ${n}, so the ${ord} differences are constant and equal <var>a</var> ${TIMES} ${n}! = ${num(a)} ${TIMES} ${fact} = ${num(D)}.</p>`,
          };
    },
  },
  {
    id: 'u1.symmetry',
    unit: UNIT,
    topic: 'Even and odd functions (symmetry)',
    make(rng) {
      const kind = rng.pick(['even', 'odd', 'neither']);
      const deg = kind === 'odd' ? rng.pick([3, 5]) : rng.pick([4, 6]);
      const coeffs = new Array(deg + 1).fill(0);
      for (let p = deg; p >= 0; p--) {
        const i = deg - p;
        const allowed = kind === 'even' ? p % 2 === 0 : kind === 'odd' ? p % 2 === 1 : true;
        if (allowed && (p === deg || rng.next() < 0.55)) coeffs[i] = rng.nonZero(-7, 7);
      }
      if (kind === 'neither') {
        // Guarantee a mix of even and odd powers.
        coeffs[deg - 1] = rng.nonZero(-7, 7);
        coeffs[deg] = rng.nonZero(-7, 7);
      }
      const choices = [
        `Even: symmetric about the <var>y</var>-axis`,
        `Odd: point symmetry about the origin`,
        'Neither',
      ];
      const correct = { even: 0, odd: 1, neither: 2 }[kind];
      return {
        prompt: `<p>Is <var>f</var>(${X}) = ${poly(coeffs)} even, odd, or neither?</p>`,
        answer: { type: 'mc', choices, correct },
        solution: {
          even: `<p>Every power of ${X} is even (a constant counts as ${X}<sup>0</sup>), so <var>f</var>(${MINUS}${X}) = <var>f</var>(${X}). Even.</p>`,
          odd: `<p>Every power of ${X} is odd and there is no constant term, so <var>f</var>(${MINUS}${X}) = ${MINUS}<var>f</var>(${X}). Odd.</p>`,
          neither: `<p>There is a mix of even and odd powers, so neither <var>f</var>(${MINUS}${X}) = <var>f</var>(${X}) nor <var>f</var>(${MINUS}${X}) = ${MINUS}<var>f</var>(${X}) holds.</p>`,
        }[kind],
      };
    },
  },
  {
    id: 'u1.transform-point',
    unit: UNIT,
    topic: 'Transformations of power functions',
    make(rng) {
      const n = rng.pick([3, 4]);
      const px = rng.pick([-2, -1, 1, 2]);
      const py = px ** n;
      const a = rng.pick([2, -1, -2, 3, 1]);
      const k = rng.pick([1, 2, -1, -2]);
      const d = rng.int(-5, 5);
      const c = rng.int(-6, 6);
      const img = [px / k + d, a * py + c];
      const inner = k === 1 ? linFactor(d) : `[${k === -1 ? MINUS : num(k)}${linFactor(d)}]`;
      const expr = `${leadConst(a)}${inner}<sup>${n}</sup>${c === 0 ? '' : ` ${c < 0 ? MINUS : '+'} ${Math.abs(c)}`}`;
      return {
        prompt: `<p>The point (${num(px)}, ${num(py)}) is on <var>y</var> = ${X}<sup>${n}</sup>. Where does it land on <var>y</var> = ${expr}?</p>`,
        answer: { type: 'point', value: img },
        solution: `<p>Use (${X}, <var>y</var>) → (${X}/<var>k</var> + <var>d</var>, <var>a</var><var>y</var> + <var>c</var>) with <var>a</var> = ${num(a)}, <var>k</var> = ${num(k)}, <var>d</var> = ${num(d)}, <var>c</var> = ${num(c)}.</p><p>${X}: ${paren(px)}/${paren(k)} + ${paren(d)} = ${num(img[0])}. <var>y</var>: ${paren(a)}(${num(py)}) + ${paren(c)} = ${num(img[1])}. Image: (${num(img[0])}, ${num(img[1])}).</p>`,
      };
    },
  },
  {
    id: 'u1.avg-rate',
    unit: UNIT,
    topic: 'Average rate of change',
    make(rng) {
      const coeffs = [rng.nonZero(-3, 3), rng.int(-4, 4), rng.int(-6, 6), rng.int(-9, 9)];
      const x1 = rng.int(-3, 2);
      const x2 = x1 + rng.int(1, 3);
      const y1 = evalPoly(coeffs, x1);
      const y2 = evalPoly(coeffs, x2);
      const rate = (y2 - y1) / (x2 - x1);
      return {
        prompt: `<p>Find the average rate of change of <var>f</var>(${X}) = ${poly(coeffs)} from ${X} = ${num(x1)} to ${X} = ${num(x2)}.</p>`,
        answer: { type: 'num', value: rate },
        solution: `<p><var>f</var>(${num(x2)}) = ${num(y2)} and <var>f</var>(${num(x1)}) = ${num(y1)}.</p><p>Slope of the secant: (${num(y2)} ${MINUS} ${paren(y1)}) / (${num(x2)} ${MINUS} ${paren(x1)}) = ${num(y2 - y1)} / ${num(x2 - x1)} = ${num(rate)}.</p>`,
      };
    },
  },
];

export const UNIT_INFO = { id: UNIT, title: 'Polynomial Functions' };
export { fromRoots };
