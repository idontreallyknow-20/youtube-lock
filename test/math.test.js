import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, check } from '../src/math/answer.js';
import { UNITS, build, pickNext, weakest, weightFor } from '../src/math/bank.js';
import { poly, linFactor, num } from '../src/math/format.js';
import { piText, exactText } from '../src/math/units/u4.js';

const near = (a, b) => Math.abs(a - b) < 1e-9;

test('evaluate reads the ways people type answers', () => {
  const cases = [
    ['3', 3], ['-3', -3], ['−3', -3], ['5/4', 1.25], ['0.75', 0.75], ['.5', 0.5],
    ['5pi/6', (5 * Math.PI) / 6], ['5π/6', (5 * Math.PI) / 6], ['pi', Math.PI], ['-pi/3', -Math.PI / 3],
    ['sqrt(3)/2', Math.sqrt(3) / 2], ['√3/2', Math.sqrt(3) / 2], ['2sqrt(3)/3', (2 * Math.sqrt(3)) / 3],
    ['-√2/2', -Math.SQRT2 / 2], ['1/sqrt(3)', 1 / Math.sqrt(3)], ['2^3', 8], ['-2^2', -4], ['(1+2)(3)', 9],
    ['x = 4', 4], ['y=-1/2', -0.5], ['150°', 150], ['3 units', 3], ['2 pi', 2 * Math.PI],
  ];
  for (const [text, want] of cases) assert.ok(near(evaluate(text), want), `${text} -> ${evaluate(text)}, want ${want}`);
  for (const bad of ['', 'abc', '3//4', '(2', '1..2', 'x']) assert.ok(Number.isNaN(evaluate(bad)), `${bad} should be unreadable`);
});

test('check handles each answer type', () => {
  assert.ok(check({ type: 'num', value: 0.75 }, '3/4').ok);
  assert.ok(check({ type: 'num', value: 1 / 3 }, '0.33').ok, 'two-decimal rounding counts');
  assert.ok(!check({ type: 'num', value: 1 / 3 }, '0.3').ok);
  assert.equal(check({ type: 'num', value: 2 }, 'banana').reason, 'unreadable');
  assert.ok(check({ type: 'set', values: [-2, 1, 3] }, '3, -2, 1').ok);
  assert.ok(check({ type: 'set', values: [-2, 1, 3] }, 'x = -2 or x = 1 or x = 3').ok);
  assert.ok(check({ type: 'set', values: [Math.PI / 6, (5 * Math.PI) / 6] }, 'pi/6, 5pi/6').ok);
  assert.equal(check({ type: 'set', values: [-2, 1, 3] }, '-2, 1').reason, 'missing');
  assert.ok(!check({ type: 'set', values: [-2, 1, 3] }, '-2, 1, 4').ok);
  assert.ok(check({ type: 'point', value: [4, 3] }, '(4, 3)').ok);
  assert.ok(check({ type: 'point', value: [0.5, -3] }, '(1/2,-3)').ok);
  assert.ok(!check({ type: 'point', value: [4, 3] }, '(3, 4)').ok);
  assert.ok(check({ type: 'mc', correct: 2 }, 2).ok);
  assert.ok(!check({ type: 'mc', correct: 2 }, 1).ok);
});

test('formatting', () => {
  assert.equal(poly([2, 0, -5, 1]).replace(/<[^>]+>/g, ''), '2x3 − 5x + 1');
  assert.equal(poly([-1, 0, 0]).replace(/<[^>]+>/g, ''), '−x2');
  assert.equal(linFactor(3).replace(/<[^>]+>/g, ''), '(x − 3)');
  assert.equal(linFactor(-2).replace(/<[^>]+>/g, ''), '(x + 2)');
  assert.equal(linFactor(0, 2).replace(/<[^>]+>/g, ''), '(2x)');
  assert.equal(num(-0.5), '−1/2');
  assert.equal(piText(5, 6), '5π/6');
  assert.equal(piText(12, 6), '2π');
  assert.equal(piText(1, 1), 'π');
  assert.equal(exactText(-Math.sqrt(3) / 2), '−√3/2');
});

function canonicalAnswer(spec) {
  if (spec.type === 'num') return String(spec.value);
  if (spec.type === 'set') return spec.values.map(String).join(', ');
  if (spec.type === 'point') return `(${spec.value[0]}, ${spec.value[1]})`;
  if (spec.type === 'mc') return spec.correct;
  throw new Error(spec.type);
}

const BAD_TEXT = [/undefined/, /NaN/, /Infinity/, /\[object/, /\+ −/, /− −/, /\+ \+/, /−−/, /\s,/];

for (const unit of UNITS) {
  for (const gen of unit.generators) {
    test(`${gen.id}: 500 random questions are well formed and self-consistent`, () => {
      for (let seed = 1; seed <= 500; seed++) {
        const q = build(gen.id, seed * 7919);
        for (const field of ['prompt', 'solution']) {
          assert.equal(typeof q[field], 'string', `${field} missing (seed ${seed})`);
          for (const re of BAD_TEXT) assert.ok(!re.test(q[field]), `${gen.id} seed ${seed} ${field} matches ${re}: ${q[field]}`);
        }
        const spec = q.answer;
        if (spec.type === 'num') assert.ok(Number.isFinite(spec.value), `num value (seed ${seed})`);
        if (spec.type === 'set') assert.ok(spec.values.length >= 1 && spec.values.every(Number.isFinite));
        if (spec.type === 'point') assert.ok(spec.value.every(Number.isFinite));
        if (spec.type === 'mc') {
          assert.ok(spec.choices.length >= 3 && spec.choices.length <= 4, `${gen.id} has ${spec.choices.length} choices`);
          assert.equal(new Set(spec.choices).size, spec.choices.length, `${gen.id} duplicate choices seed ${seed}`);
          assert.ok(spec.correct >= 0 && spec.correct < spec.choices.length, `${gen.id} correct index seed ${seed}`);
          for (const c of spec.choices) for (const re of BAD_TEXT) assert.ok(!re.test(c), `${gen.id} choice ${c}`);
        }
        assert.ok(check(spec, canonicalAnswer(spec)).ok, `${gen.id} seed ${seed} rejects its own answer ${canonicalAnswer(spec)}`);
        // Same seed, same question: reloads can't reroll an easier one.
        assert.equal(build(gen.id, seed * 7919).prompt, q.prompt);
      }
    });
  }
}

test('pickNext only uses enabled units and avoids repeating the last topic', () => {
  for (let s = 1; s <= 300; s++) {
    const q = pickNext({ units: ['u3'], seed: s, lastId: 'u3.hole' });
    assert.equal(q.unit, 'u3');
    assert.notEqual(q.id, 'u3.hole');
  }
});

test('weak topics come up more often', () => {
  assert.ok(weightFor({ tries: 10, right: 2 }) > weightFor({ tries: 10, right: 10 }));
  assert.ok(weightFor(undefined) > weightFor({ tries: 10, right: 10 }));
  const stats = { 'u1.symmetry': { tries: 10, right: 10 } };
  for (const g of UNITS[0].generators) if (g.id !== 'u1.symmetry') stats[g.id] = { tries: 10, right: 10 };
  stats['u1.end-behaviour'] = { tries: 10, right: 1 };
  let hits = 0;
  for (let s = 1; s <= 2000; s++) if (pickNext({ units: ['u1'], stats, seed: s }).id === 'u1.end-behaviour') hits++;
  // 9 topics: uniform would be ~11%. Weighted should be well above that.
  assert.ok(hits / 2000 > 0.2, `end behaviour picked ${hits} of 2000`);
  const w = weakest(stats);
  assert.equal(w[0].id, 'u1.end-behaviour');
});
