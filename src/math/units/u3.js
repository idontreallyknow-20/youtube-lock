// Unit 3: Rational Functions
// Asymptotes and intercepts of linear/linear functions, holes, reciprocals of
// quadratics, behaviour near asymptotes, rational equations and inequalities.

import { X, MINUS, poly, linFactor, num, paren, fromRoots, NE, LE, GE } from '../format.js';

const UNIT = 'u3';

/** "(3x − 2)" style for ax + b, used in numerators and denominators. */
function lin(a, b) {
  return poly([a, b]);
}

export const generators = [
  {
    id: 'u3.features',
    unit: UNIT,
    topic: 'Asymptotes and intercepts of (ax + b)/(cx + d)',
    make(rng) {
      let a, b, c, d;
      do {
        a = rng.nonZero(-5, 5);
        b = rng.int(-9, 9);
        c = rng.nonZero(-4, 4);
        d = rng.nonZero(-9, 9);
      } while (a * d - b * c === 0 || b === 0);
      const f = `<var>f</var>(${X}) = <span class="frac"><span>${lin(a, b)}</span><span>${lin(c, d)}</span></span>`;
      const ask = rng.pick(['va', 'ha', 'xint', 'yint']);
      const q = {
        va: ['the equation of the vertical asymptote', `${X} = `, -d / c,
          `Set the denominator to zero: ${lin(c, d)} = 0 gives ${X} = ${num(-d / c)}. The numerator is not zero there, so it is an asymptote, not a hole.`],
        ha: ['the equation of the horizontal asymptote', '<var>y</var> = ', a / c,
          `Both numerator and denominator are degree 1, so the horizontal asymptote is the ratio of leading coefficients: <var>y</var> = ${num(a)}/${paren(c)} = ${num(a / c)}.`],
        xint: [`the ${X}-intercept`, `${X} = `, -b / a,
          `Set the numerator to zero: ${lin(a, b)} = 0 gives ${X} = ${num(-b / a)}.`],
        yint: ['the <var>y</var>-intercept', '<var>y</var> = ', b / d,
          `Set ${X} = 0: <var>f</var>(0) = ${num(b)}/${paren(d)} = ${num(b / d)}.`],
      }[ask];
      return {
        prompt: `<p>For ${f}, find ${q[0]}.</p>`,
        answerPrefix: q[1],
        answer: { type: 'num', value: q[2] },
        solution: `<p>${q[3]}</p>`,
      };
    },
  },
  {
    id: 'u3.hole',
    unit: UNIT,
    topic: 'Holes (removable discontinuities)',
    make(rng) {
      const [h, p, q] = rng.distinct(3, -5, 5);
      const numer = fromRoots([h, p]);
      const denom = fromRoots([h, q]);
      const y = (h - p) / (h - q);
      return {
        prompt: `<p>Find the coordinates of the hole in <var>f</var>(${X}) = <span class="frac"><span>${poly(numer)}</span><span>${poly(denom)}</span></span>.</p>`,
        answer: { type: 'point', value: [h, y] },
        solution: `<p>Factor: <var>f</var>(${X}) = ${linFactor(h)}${linFactor(p)} / (${linFactor(h)}${linFactor(q)}). The common factor ${linFactor(h)} cancels, leaving ${linFactor(p)}/${linFactor(q)} with ${X} ${NE} ${num(h)}.</p><p>Hole at ${X} = ${num(h)}. Its <var>y</var>-value comes from the simplified function: (${num(h)} ${p > 0 ? MINUS : '+'} ${Math.abs(p)})/(${num(h)} ${q > 0 ? MINUS : '+'} ${Math.abs(q)}) = ${num(y)}. Hole at (${num(h)}, ${num(y)}).</p>`,
      };
    },
  },
  {
    id: 'u3.reciprocal-quadratic',
    unit: UNIT,
    topic: 'Reciprocal of a quadratic',
    make(rng) {
      const roots = rng.distinct(2, -6, 6);
      const denom = fromRoots(roots);
      return {
        prompt: `<p>Find all vertical asymptotes of <var>f</var>(${X}) = <span class="frac"><span>1</span><span>${poly(denom)}</span></span>. Give the ${X}-values.</p>`,
        answer: { type: 'set', values: roots },
        solution: `<p>Factor the denominator: ${linFactor(roots[0])}${linFactor(roots[1])}. It is zero at ${X} = ${roots.map(num).join(' and ')}, and the numerator is never zero, so both are vertical asymptotes.</p>`,
      };
    },
  },
  {
    id: 'u3.near-asymptote',
    unit: UNIT,
    topic: 'Behaviour near a vertical asymptote',
    make(rng) {
      const h = rng.nonZero(-6, 6);
      const a = rng.nonZero(-5, 5);
      const side = rng.pick(['+', '-']);
      // a/(x − h): just right of h the denominator is small positive.
      const goesUp = (a > 0) === (side === '+');
      const choices = [`+∞`, `${MINUS}∞`, '0', `${num(h)}`];
      return {
        prompt: `<p>For <var>f</var>(${X}) = <span class="frac"><span>${num(a)}</span><span>${poly([1, -h])}</span></span>, what happens to <var>f</var>(${X}) as ${X} → ${num(h)}<sup>${side === '+' ? '+' : MINUS}</sup>?</p>`,
        answer: { type: 'mc', choices, correct: goesUp ? 0 : 1 },
        solution: `<p>Try ${X} just ${side === '+' ? 'right' : 'left'} of ${num(h)}, like ${num(h + (side === '+' ? 0.01 : -0.01))}. The denominator is a tiny ${side === '+' ? 'positive' : 'negative'} number and the numerator is ${a > 0 ? 'positive' : 'negative'}, so <var>f</var>(${X}) grows without bound toward ${goesUp ? '+∞' : `${MINUS}∞`}.</p>`,
      };
    },
  },
  {
    id: 'u3.solve-equation',
    unit: UNIT,
    topic: 'Solving rational equations',
    make(rng) {
      let a, d, k, x0, b;
      do {
        a = rng.nonZero(-4, 5);
        d = rng.nonZero(-6, 6);
        k = rng.nonZero(-5, 5);
        x0 = rng.int(-6, 6);
        b = k * (x0 + d) - a * x0;
      } while (a === k || x0 === -d || Math.abs(b) > 30);
      return {
        prompt: `<p>Solve <span class="frac"><span>${lin(a, b)}</span><span>${lin(1, d)}</span></span> = ${num(k)}.</p>`,
        answerPrefix: `${X} = `,
        answer: { type: 'num', value: x0 },
        solution: `<p>Restriction: ${X} ${NE} ${num(-d)}. Multiply both sides by ${lin(1, d)}: ${lin(a, b)} = ${num(k)}(${lin(1, d)}).</p><p>${lin(a, b)} = ${lin(k, k * d)}, so ${num(a - k)}${X} = ${num(k * d - b)} and ${X} = ${num(x0)}. It is not the restricted value, so it stands.</p>`,
      };
    },
  },
  {
    id: 'u3.inequality',
    unit: UNIT,
    topic: 'Rational inequalities',
    make(rng) {
      const [p, q] = rng.distinct(2, -6, 6);
      const op = rng.pick(['<', '>', '≤', '≥']);
      const lo = Math.min(p, q);
      const hi = Math.max(p, q);
      // (x − p)/(x − q): negative strictly between the two critical values.
      const between = `${num(lo)} ${lo === p && (op === '≤' || op === '≥') ? LE : '&lt;'} ${X} ${hi === p && (op === '≤' || op === '≥') ? LE : '&lt;'} ${num(hi)}`;
      const outside = `${X} ${lo === p && (op === '≤' || op === '≥') ? LE : '&lt;'} ${num(lo)} or ${X} ${hi === p && (op === '≤' || op === '≥') ? GE : '&gt;'} ${num(hi)}`;
      const wantNegative = op === '<' || op === '≤';
      const right = wantNegative ? between : outside;
      // Distractors: the other region, and each region with the endpoints handled wrongly.
      const allIncl = `${num(lo)} ${LE} ${X} ${LE} ${num(hi)}`;
      const outIncl = `${X} ${LE} ${num(lo)} or ${X} ${GE} ${num(hi)}`;
      const strictBetween = `${num(lo)} &lt; ${X} &lt; ${num(hi)}`;
      const strictOut = `${X} &lt; ${num(lo)} or ${X} &gt; ${num(hi)}`;
      const pool = [...new Set([right, wantNegative ? outside : between, allIncl, outIncl, strictBetween, strictOut])];
      const others = rng.shuffle(pool.filter((s) => s !== right)).slice(0, 3);
      const choices = rng.shuffle([right, ...others]);
      const opHtml = { '<': '&lt;', '>': '&gt;', '≤': LE, '≥': GE }[op];
      return {
        prompt: `<p>Solve <span class="frac"><span>${poly([1, -p])}</span><span>${poly([1, -q])}</span></span> ${opHtml} 0.</p>`,
        answer: { type: 'mc', choices, correct: choices.indexOf(right) },
        solution: `<p>Critical values: ${X} = ${num(p)} (numerator zero) and ${X} = ${num(q)} (denominator zero, never included). The quotient is negative between them and positive outside.</p><p>${op === '≤' || op === '≥' ? `Because the inequality includes 0, ${X} = ${num(p)} is allowed but ${X} = ${num(q)} is not. ` : ''}Answer: ${right}.</p>`,
      };
    },
  },
];

export const UNIT_INFO = { id: UNIT, title: 'Rational Functions' };
