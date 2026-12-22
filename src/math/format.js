// Turns numbers and polynomials into readable HTML. Variables are wrapped in <var>
// so the stylesheet can set them in italic serif, like a textbook.

export const MINUS = '−';
export const X = '<var>x</var>';

const sup = (n) => `<sup>${n}</sup>`;

function gcd(a, b) {
  a = Math.abs(a); b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

/** Best small fraction for v, or null if v is not a clean fraction with denominator <= 24. */
export function toFraction(v) {
  if (!Number.isFinite(v)) return null;
  for (let den = 1; den <= 24; den++) {
    const num = Math.round(v * den);
    if (Math.abs(num / den - v) < 1e-9) {
      const g = gcd(num, den) || 1;
      return { num: num / g, den: den / g };
    }
  }
  return null;
}

/** 3, −2, 5/4, −0.37 (plain text, proper minus sign). */
export function num(v) {
  if (Object.is(v, -0)) v = 0;
  const f = toFraction(v);
  let s;
  if (f) s = f.den === 1 ? String(Math.abs(f.num)) : `${Math.abs(f.num)}/${f.den}`;
  else s = String(Math.abs(Math.round(v * 1000) / 1000));
  return (v < 0 ? MINUS : '') + s;
}

/** Number in parentheses when negative, for substitutions like P(−2). */
export function paren(v) {
  return v < 0 ? `(${num(v)})` : num(v);
}

/**
 * Polynomial from coefficients, highest power first.
 * poly([2, 0, -5, 1]) -> "2x³ − 5x + 1"
 */
export function poly(coeffs, v = X) {
  const deg = coeffs.length - 1;
  const parts = [];
  coeffs.forEach((c, i) => {
    if (c === 0) return;
    const p = deg - i;
    const abs = Math.abs(c);
    let body;
    if (p === 0) body = num(abs);
    else {
      const coef = abs === 1 ? '' : num(abs);
      body = coef + v + (p > 1 ? sup(p) : '');
    }
    if (parts.length === 0) parts.push((c < 0 ? MINUS : '') + body);
    else parts.push(` ${c < 0 ? MINUS : '+'} ${body}`);
  });
  return parts.length ? parts.join('') : '0';
}

/** (x − 3), (x + 2), x, (2x − 1). root form: coefficient a, root r means (a·x − a·r). */
export function linFactor(r, a = 1, v = X) {
  const lead = a === 1 ? '' : a === -1 ? MINUS : num(a);
  const c = -a * r;
  if (c === 0) return a === 1 ? v : `(${lead}${v})`;
  return `(${lead}${v} ${c < 0 ? MINUS : '+'} ${num(Math.abs(c))})`;
}

/** Factor raised to a power: (x − 3)², x³. */
export function powFactor(factorHtml, m) {
  return m === 1 ? factorHtml : factorHtml + sup(m);
}

/** Leading constant in front of a product: "", "−", "3", "−2". */
export function leadConst(a) {
  if (a === 1) return '';
  if (a === -1) return MINUS;
  return num(a);
}

/** Multiply polynomials given as coefficient arrays (highest power first). */
export function polyMul(p, q) {
  const out = new Array(p.length + q.length - 1).fill(0);
  p.forEach((a, i) => q.forEach((b, j) => { out[i + j] += a * b; }));
  return out;
}

/** Expand a·Π(x − r_i) into coefficients. */
export function fromRoots(roots, a = 1) {
  return roots.reduce((acc, r) => polyMul(acc, [1, -r]), [a]);
}

export function evalPoly(coeffs, x) {
  return coeffs.reduce((acc, c) => acc * x + c, 0);
}

/** Union of intervals as plain readable text, e.g. "x < −2 or 1 < x < 3". */
export function joinOr(parts) {
  return parts.join(' or ');
}

export const LE = '≤';
export const GE = '≥';
export const NE = '≠';
export const PI = 'π';
export const SQRT = '√';
export const TIMES = '×';
export const INF = '∞';
