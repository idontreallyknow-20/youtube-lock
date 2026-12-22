// All question generators in one place, plus the picker that leans toward weak topics.

import { makeRng, randomSeed } from './rng.js';
import * as u1 from './units/u1.js';
import * as u2 from './units/u2.js';
import * as u3 from './units/u3.js';
import * as u4 from './units/u4.js';

export const UNITS = [u1, u2, u3, u4].map((m) => ({ ...m.UNIT_INFO, generators: m.generators }));

const BY_ID = new Map(UNITS.flatMap((u) => u.generators.map((g) => [g.id, g])));

export function unitTitle(id) {
  return UNITS.find((u) => u.id === id)?.title ?? id;
}

export function topicOf(genId) {
  return BY_ID.get(genId)?.topic ?? genId;
}

/** Rebuild a question exactly from its id and seed. */
export function build(genId, seed) {
  const gen = BY_ID.get(genId);
  if (!gen) throw new Error(`no generator ${genId}`);
  const q = gen.make(makeRng(seed));
  return { id: genId, seed, unit: gen.unit, topic: gen.topic, ...q };
}

/**
 * Weight for a topic: new topics and topics you miss come up more often.
 * stats[genId] = { tries, right }.
 */
export function weightFor(stat) {
  if (!stat || stat.tries === 0) return 2;
  const miss = 1 - stat.right / stat.tries;
  const confidence = Math.min(stat.tries, 8) / 8; // don't over-trust 1 or 2 tries
  return 1 + 3 * miss * confidence + (1 - confidence);
}

/** Pick the next question from the enabled units. Avoids repeating the last topic. */
export function pickNext({ units, stats = {}, lastId = null, seed = randomSeed() }) {
  const rng = makeRng(seed);
  const pool = UNITS.filter((u) => units.includes(u.id)).flatMap((u) => u.generators);
  if (pool.length === 0) throw new Error('no units enabled');
  const candidates = pool.length > 1 ? pool.filter((g) => g.id !== lastId) : pool;
  const weights = candidates.map((g) => weightFor(stats[g.id]));
  let r = rng.next() * weights.reduce((a, b) => a + b, 0);
  let chosen = candidates[candidates.length - 1];
  for (let i = 0; i < candidates.length; i++) {
    r -= weights[i];
    if (r <= 0) { chosen = candidates[i]; break; }
  }
  return build(chosen.id, rng.int(1, 2 ** 31 - 1));
}

/** The topics you get wrong most, for the "work on this" list. */
export function weakest(stats, limit = 3) {
  return Object.entries(stats)
    .filter(([id, s]) => BY_ID.has(id) && s.tries >= 2 && s.right < s.tries)
    .map(([id, s]) => ({ id, topic: topicOf(id), unit: BY_ID.get(id).unit, ...s, rate: s.right / s.tries }))
    .sort((a, b) => a.rate - b.rate || b.tries - a.tries)
    .slice(0, limit);
}
