// Reads what you typed and checks it. Accepts the ways people actually write answers:
// 5pi/6, 5π/6, √3/2, sqrt(3)/2, -1/2, 0.5, 2^3, "x = 4", "(4, 3)", "-2, 1, 3".
// No eval: a small recursive-descent parser handles + − × ÷ ^, brackets, π, e and √.

const FUNCS = {
  sqrt: Math.sqrt,
};
const CONSTS = {
  pi: Math.PI,
  e: Math.E,
};

function tokenize(src) {
  const s = src
    .toLowerCase()
    .replace(/−|–|—/g, '-') // minus signs and dashes
    .replace(/×|⋅|·/g, '*')
    .replace(/÷/g, '/')
    .replace(/π/g, 'pi')
    .replace(/√/g, 'sqrt')
    .replace(/°|degrees?|deg|radians?|rad\b|units?/g, '')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3');
  const tokens = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      const text = s.slice(i, j);
      if ((text.match(/\./g) || []).length > 1) throw new Error('bad number');
      tokens.push({ t: 'num', v: parseFloat(text) });
      i = j;
      continue;
    }
    if (/[a-z]/.test(ch)) {
      let j = i;
      while (j < s.length && /[a-z]/.test(s[j])) j++;
      const word = s.slice(i, j);
      // Split runs like "pisqrt" is not worth supporting; but "sqrtpi" or "2pi" is handled by implicit multiply.
      if (word in FUNCS) tokens.push({ t: 'fn', v: word });
      else if (word in CONSTS) tokens.push({ t: 'num', v: CONSTS[word] });
      else if (word === 'sqrtpi') { tokens.push({ t: 'fn', v: 'sqrt' }, { t: 'num', v: Math.PI }); }
      else throw new Error(`unknown word ${word}`);
      i = j;
      continue;
    }
    if ('+-*/^()'.includes(ch)) {
      tokens.push({ t: ch });
      i++;
      continue;
    }
    throw new Error(`unexpected ${ch}`);
  }
  return tokens;
}

function parse(tokens) {
  let pos = 0;
  const peek = () => tokens[pos];
  const take = () => tokens[pos++];
  const startsPrimary = (tok) => tok && (tok.t === 'num' || tok.t === 'fn' || tok.t === '(');

  function expr() {
    let v = term();
    while (peek() && (peek().t === '+' || peek().t === '-')) {
      const op = take().t;
      const r = term();
      v = op === '+' ? v + r : v - r;
    }
    return v;
  }
  function term() {
    let v = unary();
    for (;;) {
      const tok = peek();
      if (tok && (tok.t === '*' || tok.t === '/')) {
        take();
        const r = unary();
        v = tok.t === '*' ? v * r : v / r;
      } else if (startsPrimary(tok)) {
        v *= power(); // implicit multiplication: 2pi, 3sqrt(2), 2(x)
      } else return v;
    }
  }
  function unary() {
    const tok = peek();
    if (tok && tok.t === '-') { take(); return -unary(); }
    if (tok && tok.t === '+') { take(); return unary(); }
    return power();
  }
  function power() {
    const base = primary();
    if (peek() && peek().t === '^') {
      take();
      return base ** unary();
    }
    return base;
  }
  function primary() {
    const tok = take();
    if (!tok) throw new Error('unexpected end');
    if (tok.t === 'num') return tok.v;
    if (tok.t === '(') {
      const v = expr();
      if (!peek() || peek().t !== ')') throw new Error('missing )');
      take();
      return v;
    }
    if (tok.t === 'fn') return FUNCS[tok.v](power());
    throw new Error(`unexpected ${tok.t}`);
  }

  const v = expr();
  if (pos !== tokens.length) throw new Error('extra input');
  return v;
}

/** Numeric value of a typed expression, or NaN if it can't be read. */
export function evaluate(text) {
  try {
    const cleaned = String(text).replace(/^\s*[a-z]\s*=\s*/i, ''); // "x = 4"
    if (!cleaned.trim()) return NaN;
    const v = parse(tokenize(cleaned));
    return Number.isFinite(v) ? v : NaN;
  } catch {
    return NaN;
  }
}

/** Close enough: exact within rounding, or typed to 2 decimal places. */
export function close(got, want) {
  if (!Number.isFinite(got) || !Number.isFinite(want)) return false;
  const tol = Math.max(0.005, 1e-6 * Math.abs(want));
  return Math.abs(got - want) <= tol;
}

/** Split "−2, 1 and 3" / "x = −2 or x = 1" / "{1; 2}" into the individual values. */
export function splitList(text) {
  return String(text)
    .replace(/[{}\[\]]/g, '')
    .split(/,|;|\band\b|\bor\b/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

function readPoint(text) {
  const m = String(text).trim().match(/^\(?\s*([^,]+?)\s*,\s*([^,]+?)\s*\)?$/);
  if (!m) return null;
  const x = evaluate(m[1]);
  const y = evaluate(m[2]);
  return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : null;
}

/**
 * Check a typed answer against a question's answer spec.
 * Returns { ok, reason } where reason explains an unreadable answer.
 */
export function check(spec, input) {
  if (spec.type === 'mc') {
    return { ok: Number(input) === spec.correct };
  }
  const text = String(input ?? '').trim();
  if (!text) return { ok: false, reason: 'empty' };

  if (spec.type === 'num') {
    const v = evaluate(text);
    if (Number.isNaN(v)) return { ok: false, reason: 'unreadable' };
    return { ok: close(v, spec.value) };
  }

  if (spec.type === 'set') {
    const vals = splitList(text).map(evaluate);
    if (vals.some(Number.isNaN)) return { ok: false, reason: 'unreadable' };
    const want = spec.values.slice();
    // Ignore exact repeats of the same value ("2, 2, -1" counts as {2, -1}).
    const got = vals.filter((v, i) => vals.findIndex((w) => close(w, v)) === i);
    if (got.length !== want.length) return { ok: false, reason: got.length < want.length ? 'missing' : 'extra' };
    const remaining = want.slice();
    for (const g of got) {
      const idx = remaining.findIndex((w) => close(g, w));
      if (idx === -1) return { ok: false };
      remaining.splice(idx, 1);
    }
    return { ok: true };
  }

  if (spec.type === 'point') {
    const p = readPoint(text);
    if (!p) return { ok: false, reason: 'unreadable' };
    return { ok: close(p[0], spec.value[0]) && close(p[1], spec.value[1]) };
  }

  throw new Error(`unknown answer type ${spec.type}`);
}

export const HINTS = {
  num: 'Type a number or exact value: 5/4, -3, 5pi/6, sqrt(3)/2',
  set: 'Separate answers with commas: -2, 1, 3',
  point: 'Type a point: (4, 3)',
};
