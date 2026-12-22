// Seeded random numbers so a question can be rebuilt exactly from (generator id, seed).
// That lets the lock page survive a reload without handing out a fresh, easier question.

export function makeRng(seed) {
  let a = seed >>> 0;
  const next = () => {
    // mulberry32
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  const pick = (arr) => arr[Math.floor(next() * arr.length)];
  const nonZero = (lo, hi) => {
    let v = 0;
    while (v === 0) v = int(lo, hi);
    return v;
  };
  const sign = () => (next() < 0.5 ? -1 : 1);
  const shuffle = (arr) => {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  /** n distinct integers in [lo, hi]. */
  const distinct = (n, lo, hi, exclude = []) => {
    const out = [];
    while (out.length < n) {
      const v = int(lo, hi);
      if (!out.includes(v) && !exclude.includes(v)) out.push(v);
    }
    return out;
  };
  return { next, int, pick, nonZero, sign, shuffle, distinct };
}

export function randomSeed() {
  return Math.floor(Math.random() * 2 ** 31);
}
