// Unit 4: Trigonometric Functions in Radians
// Radian conversion, exact values with CAST, reciprocal ratios, angles from a ratio,
// period / amplitude / max / min of transformed sinusoids, arc length, angular velocity.

import { MINUS, PI, SQRT, LE, num, toFraction } from '../format.js';

const UNIT = 'u4';
const TH = '<var>θ</var>';
const X = '<var>x</var>';

/** n·π/d written the way a teacher would: π/6, 5π/6, π, 7π/4, 2π, −π/3. */
export function piText(n, d = 1) {
  const f = toFraction(n / d);
  let { num: p, den: q } = f;
  if (p === 0) return '0';
  const neg = p < 0;
  p = Math.abs(p);
  const top = (p === 1 ? '' : String(p)) + PI;
  return (neg ? MINUS : '') + (q === 1 ? top : `${top}/${q}`);
}

// Exact values that show up with special triangles.
const EXACT = [
  [0, '0'],
  [0.5, '1/2'],
  [Math.SQRT2 / 2, `${SQRT}2/2`],
  [Math.sqrt(3) / 2, `${SQRT}3/2`],
  [1, '1'],
  [Math.sqrt(3), `${SQRT}3`],
  [Math.sqrt(3) / 3, `${SQRT}3/3`],
  [2, '2'],
  [2 * Math.sqrt(3) / 3, `2${SQRT}3/3`],
  [Math.SQRT2, `${SQRT}2`],
];

export function exactText(v) {
  for (const [val, text] of EXACT) {
    if (Math.abs(Math.abs(v) - val) < 1e-9) return (v < -1e-12 ? MINUS : '') + text;
  }
  return num(v);
}

/** Special angles in [0, 2π] as {n, d} meaning nπ/d. */
function specialAngles() {
  const out = [];
  for (let k = 0; k <= 12; k++) out.push({ n: k, d: 6 });
  for (let k = 1; k <= 8; k += 2) out.push({ n: k, d: 4 });
  for (let k = 0; k <= 4; k++) out.push({ n: k, d: 2 });
  const seen = new Set();
  return out.filter(({ n, d }) => {
    const key = Math.round((n / d) * 1e6);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
const ANGLES = specialAngles();

function quadrantInfo(rad) {
  const t = ((rad % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const eps = 1e-9;
  if (Math.abs(t) < eps || Math.abs(t - Math.PI) < eps || Math.abs(t - Math.PI / 2) < eps || Math.abs(t - 1.5 * Math.PI) < eps) {
    return { axis: true };
  }
  const q = t < Math.PI / 2 ? 1 : t < Math.PI ? 2 : t < 1.5 * Math.PI ? 3 : 4;
  const ref = [t, Math.PI - t, t - Math.PI, 2 * Math.PI - t][q - 1];
  return { q, ref, positive: ['all three ratios', 'sine (and cosecant)', 'tangent (and cotangent)', 'cosine (and secant)'][q - 1] };
}

// Floating point gives sin(π) = 1.2e-16. Snap anything that is really an integer.
const snap = (v) => (Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v) + 0 : v);

const FN = {
  sin: (t) => snap(Math.sin(t)),
  cos: (t) => snap(Math.cos(t)),
  tan: (t) => snap(Math.tan(t)),
  csc: (t) => snap(1 / Math.sin(t)),
  sec: (t) => snap(1 / Math.cos(t)),
  cot: (t) => snap(Math.cos(t) / Math.sin(t)),
};

function defined(fn, t) {
  const v = FN[fn](t);
  return Number.isFinite(v) && Math.abs(v) < 1e6;
}

function explainExact(fn, n, d, v) {
  const t = (n / d) * Math.PI;
  const info = quadrantInfo(t);
  if (info.axis) {
    return `<p>${piText(n, d)} lies on an axis. Read it from the unit circle point (cos, sin) = (${exactText(Math.cos(t))}, ${exactText(Math.sin(t))}), so ${fn} ${piText(n, d)} = ${exactText(v)}.</p>`;
  }
  const refFrac = toFraction(info.ref / Math.PI);
  return `<p>${piText(n, d)} is in quadrant ${info.q}, with reference angle ${piText(refFrac.num, refFrac.den)}. CAST: in quadrant ${info.q} ${info.positive} ${info.q === 1 ? 'are' : 'is'} positive.</p><p>From the special triangle, ${fn} ${piText(refFrac.num, refFrac.den)} = ${exactText(Math.abs(v))}, so ${fn} ${piText(n, d)} = ${exactText(v)}.</p>`;
}

export const generators = [
  {
    id: 'u4.deg-to-rad',
    unit: UNIT,
    topic: 'Degrees to radians',
    make(rng) {
      const deg = rng.pick([15, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330, 360, 405, 480, -45, -120]);
      const f = toFraction(deg / 180);
      return {
        prompt: `<p>Convert ${num(deg)}° to radians. Give an exact answer in terms of π.</p>`,
        answer: { type: 'num', value: (deg * Math.PI) / 180 },
        solution: `<p>Multiply by π/180: ${num(deg)} × π/180 = ${piText(f.num, f.den)}.</p>`,
        hint: 'Type π as pi, e.g. 5pi/6',
      };
    },
  },
  {
    id: 'u4.rad-to-deg',
    unit: UNIT,
    topic: 'Radians to degrees',
    make(rng) {
      const { n, d } = rng.pick(ANGLES.filter((a) => a.n !== 0));
      const deg = (n / d) * 180;
      return {
        prompt: `<p>Convert ${piText(n, d)} to degrees.</p>`,
        answer: { type: 'num', value: deg },
        solution: `<p>Multiply by 180/π: ${piText(n, d)} × 180/π = ${num(deg)}°.</p>`,
      };
    },
  },
  {
    id: 'u4.exact-primary',
    unit: UNIT,
    topic: 'Exact values of sin, cos, tan (CAST)',
    make(rng) {
      let fn, a;
      do {
        fn = rng.pick(['sin', 'cos', 'tan']);
        a = rng.pick(ANGLES);
      } while (!defined(fn, (a.n / a.d) * Math.PI));
      const v = FN[fn]((a.n / a.d) * Math.PI);
      return {
        prompt: `<p>Find the exact value of ${fn} ${piText(a.n, a.d)}.</p>`,
        answer: { type: 'num', value: v },
        solution: explainExact(fn, a.n, a.d, v),
        hint: 'Type roots as sqrt(3)/2 or √3/2',
      };
    },
  },
  {
    id: 'u4.exact-reciprocal',
    unit: UNIT,
    topic: 'Exact values of csc, sec, cot',
    make(rng) {
      let fn, a;
      do {
        fn = rng.pick(['csc', 'sec', 'cot']);
        a = rng.pick(ANGLES);
      } while (!defined(fn, (a.n / a.d) * Math.PI));
      const t = (a.n / a.d) * Math.PI;
      const v = FN[fn](t);
      const base = { csc: 'sin', sec: 'cos', cot: 'tan' }[fn];
      const baseVal = fn === 'cot' ? Math.tan(t) : FN[base](t);
      const baseText = fn === 'cot' && Math.abs(Math.cos(t)) < 1e-12 ? null : exactText(baseVal);
      return {
        prompt: `<p>Find the exact value of ${fn} ${piText(a.n, a.d)}.</p>`,
        answer: { type: 'num', value: v },
        solution: baseText
          ? `<p>${fn} is the reciprocal of ${base}. ${base} ${piText(a.n, a.d)} = ${baseText}, so ${fn} ${piText(a.n, a.d)} = 1 ÷ (${baseText}) = ${exactText(v)}. Rationalized, ${SQRT}3/3 is the same as 1/${SQRT}3.</p>`
          : `<p>cot = cos/sin. At ${piText(a.n, a.d)}, cos = 0, so cot ${piText(a.n, a.d)} = 0.</p>`,
        hint: 'Type roots as sqrt(3) or 2sqrt(3)/3',
      };
    },
  },
  {
    id: 'u4.solve-ratio',
    unit: UNIT,
    topic: 'Angles from an exact ratio (0 to 2π)',
    make(rng) {
      let fn, a, v, sols;
      do {
        sols = null;
        fn = rng.pick(['sin', 'cos', 'tan']);
        a = rng.pick(ANGLES.filter((x) => x.n / x.d < 2));
        const t = (a.n / a.d) * Math.PI;
        if (!defined(fn, t)) continue;
        v = FN[fn](t);
        sols = ANGLES
          .filter((x) => x.n / x.d <= 2)
          .map((x) => (x.n / x.d) * Math.PI)
          .filter((s) => defined(fn, s) && Math.abs(FN[fn](s) - v) < 1e-9);
      } while (!sols || sols.length !== 2 || Math.abs(v) < 1e-9 || quadrantInfo(sols[0]).axis);
      return {
        prompt: `<p>Solve ${fn} ${TH} = ${exactText(v)} for 0 ${LE} ${TH} ${LE} 2π. Give every solution.</p>`,
        answer: { type: 'set', values: sols },
        solution: `<p>Reference angle: ${fn} of it is ${exactText(Math.abs(v))}, so the reference angle is ${(() => { const r = quadrantInfo(sols[0]).ref; const f = toFraction(r / Math.PI); return piText(f.num, f.den); })()}.</p><p>${fn} is ${v > 0 ? 'positive' : 'negative'} in quadrants ${{ sin: v > 0 ? '1 and 2' : '3 and 4', cos: v > 0 ? '1 and 4' : '2 and 3', tan: v > 0 ? '1 and 3' : '2 and 4' }[fn]}. That gives ${TH} = ${sols.map((s) => { const f = toFraction(s / Math.PI); return piText(f.num, f.den); }).join(' and ')}.</p>`,
        hint: 'Separate with commas: pi/6, 5pi/6',
      };
    },
  },
  {
    id: 'u4.sinusoid-features',
    unit: UNIT,
    topic: 'Period, amplitude, max and min of sinusoids',
    make(rng) {
      const fn = rng.pick(['sin', 'cos']);
      const a = rng.pick([1, 2, 3, 4, -2, -3, 0.5]);
      const k = rng.pick([2, 3, 4, 0.5]);
      const dPi = rng.pick([[0, 1], [1, 6], [1, 4], [1, 3], [1, 2], [-1, 4], [-1, 3]]);
      const c = rng.int(-4, 4);
      const kText = k === 0.5 ? '(1/2)' : String(k);
      const inner = dPi[0] === 0
        ? `${kText}${X}`
        : `${kText}(${X} ${dPi[0] > 0 ? MINUS : '+'} ${piText(Math.abs(dPi[0]), dPi[1])})`;
      const aText = a === 1 ? '' : a === -1 ? MINUS : a === 0.5 ? '(1/2)' : num(a);
      const eq = `<var>y</var> = ${aText}${fn}[${inner}]${c === 0 ? '' : ` ${c < 0 ? MINUS : '+'} ${Math.abs(c)}`}`;
      const ask = rng.pick(['period', 'amplitude', 'max', 'min']);
      const amp = Math.abs(a);
      const q = {
        period: ['period', (2 * Math.PI) / k, `Period = 2π/<var>k</var> = 2π/${kText} = ${(() => { const f = toFraction(2 / k); return piText(f.num, f.den); })()}.`],
        amplitude: ['amplitude', amp, `Amplitude = |<var>a</var>| = ${num(amp)}. A negative <var>a</var> reflects the graph but the amplitude stays positive.`],
        max: ['maximum value', c + amp, `Max = <var>c</var> + |<var>a</var>| = ${num(c)} + ${num(amp)} = ${num(c + amp)}.`],
        min: ['minimum value', c - amp, `Min = <var>c</var> ${MINUS} |<var>a</var>| = ${num(c)} ${MINUS} ${num(amp)} = ${num(c - amp)}.`],
      }[ask];
      return {
        prompt: `<p>What is the ${q[0]} of ${eq}?</p>`,
        answer: { type: 'num', value: q[1] },
        solution: `<p>${q[2]}</p>`,
        hint: ask === 'period' ? 'Type π as pi, e.g. 2pi/3' : undefined,
      };
    },
  },
  {
    id: 'u4.arc-length',
    unit: UNIT,
    topic: 'Arc length and radian measure',
    make(rng) {
      const r = rng.int(2, 12);
      const a = rng.pick(ANGLES.filter((x) => x.n !== 0 && x.n / x.d <= 2));
      const theta = (a.n / a.d) * Math.PI;
      const arc = r * theta;
      const f = toFraction((r * a.n) / a.d);
      if (rng.next() < 0.6) {
        return {
          prompt: `<p>A circle has radius ${r} cm. Find the arc length subtended by a central angle of ${piText(a.n, a.d)}. Exact, in terms of π.</p>`,
          answer: { type: 'num', value: arc },
          solution: `<p><var>a</var> = <var>r</var>${TH} = ${r} × ${piText(a.n, a.d)} = ${piText(f.num, f.den)} cm.</p>`,
          hint: 'Type π as pi, e.g. 10pi/3',
        };
      }
      return {
        prompt: `<p>An arc of length ${piText(f.num, f.den)} cm sits on a circle of radius ${r} cm. What is the central angle in radians?</p>`,
        answer: { type: 'num', value: theta },
        solution: `<p>${TH} = <var>a</var>/<var>r</var> = (${piText(f.num, f.den)}) ÷ ${r} = ${piText(a.n, a.d)}.</p>`,
        hint: 'Type π as pi, e.g. 3pi/4',
      };
    },
  },
  {
    id: 'u4.angular-velocity',
    unit: UNIT,
    topic: 'Angular velocity',
    make(rng) {
      const rpm = rng.pick([15, 20, 30, 45, 60, 90, 120, 150, 180, 240, 300]);
      const w = (rpm * 2 * Math.PI) / 60;
      const f = toFraction(rpm / 30);
      return {
        prompt: `<p>A wheel turns at ${rpm} revolutions per minute. What is its angular velocity in radians per second? Exact, in terms of π.</p>`,
        answer: { type: 'num', value: w },
        solution: `<p>One revolution is 2π radians and one minute is 60 s: ${rpm} × 2π ÷ 60 = ${piText(f.num, f.den)} rad/s.</p>`,
        hint: 'Type π as pi, e.g. 3pi',
      };
    },
  },
];

export const UNIT_INFO = { id: UNIT, title: 'Trigonometric Functions in Radians' };
