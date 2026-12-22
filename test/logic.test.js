import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS, normalizeSettings, loosens, isLocked, unlocksLeft, newChallenge, applyAnswer,
  isComplete, grantUnlock, recordStats, safeYouTubeUrl, formatClock, today, MAX_PENALTY,
} from '../src/logic.js';

const NOON = new Date(2026, 8, 22, 12, 0, 0).getTime();
const base = (over = {}) => ({ settings: normalizeSettings(), unlockedUntil: 0, unlocksToday: null, stats: {}, daily: null, ...over });

test('settings are clamped and filled in', () => {
  const s = normalizeSettings({ questionsPerUnlock: 99, minutesPerUnlock: 1, unlocksPerDay: -4, units: ['u9'], settingsQuestions: 'x' });
  assert.equal(s.questionsPerUnlock, 10);
  assert.equal(s.minutesPerUnlock, 5);
  assert.equal(s.unlocksPerDay, 0);
  assert.deepEqual(s.units, DEFAULT_SETTINGS.units, 'no valid units falls back to all');
  assert.equal(s.settingsQuestions, DEFAULT_SETTINGS.settingsQuestions);
  assert.equal(normalizeSettings({ blockAllYouTube: false }).blockAllYouTube, false);
});

test('only loosening changes need the settings questions', () => {
  const s = normalizeSettings();
  assert.ok(loosens(s, { ...s, minutesPerUnlock: 30 }));
  assert.ok(loosens(s, { ...s, questionsPerUnlock: 2 }));
  assert.ok(loosens(s, { ...s, unlocksPerDay: 5 }));
  assert.ok(loosens(s, { ...s, blockAllYouTube: false }));
  assert.ok(loosens(s, { ...s, settingsQuestions: 3 }));
  assert.ok(!loosens(s, { ...s, minutesPerUnlock: 10, questionsPerUnlock: 5, unlocksPerDay: 1 }));
  assert.ok(!loosens(s, { ...s, units: ['u1'] }), 'changing units is always allowed');
});

test('locked until an unlock, then locked again when it runs out', () => {
  const st = base();
  assert.ok(isLocked(st, NOON));
  const g = grantUnlock(st, NOON);
  assert.equal(g.unlockedUntil, NOON + 20 * 60_000);
  const open = { ...st, ...g };
  assert.ok(!isLocked(open, NOON + 19 * 60_000));
  assert.ok(isLocked(open, NOON + 20 * 60_000));
  assert.ok(!isLocked(base({ settings: normalizeSettings({ blockAllYouTube: false }) }), NOON), 'shorts-only mode never locks YouTube');
});

test('daily unlock limit resets at midnight', () => {
  let st = base();
  for (let i = 0; i < 3; i++) st = { ...st, ...grantUnlock(st, NOON + i) };
  assert.equal(unlocksLeft(st, NOON), 0);
  assert.equal(grantUnlock(st, NOON), null);
  const tomorrow = NOON + 24 * 3600_000;
  assert.equal(unlocksLeft(st, tomorrow), 3);
  assert.equal(grantUnlock(base({ settings: normalizeSettings({ unlocksPerDay: 0 }) }), NOON), null, '0 per day never unlocks');
});

test('wrong answers add questions, capped', () => {
  let ch = newChallenge('unlock', normalizeSettings());
  assert.equal(ch.needed, 3);
  for (let i = 0; i < 10; i++) ch = applyAnswer(ch, false);
  assert.equal(ch.needed, 3 + MAX_PENALTY);
  for (let i = 0; i < 5; i++) ch = applyAnswer(ch, true);
  assert.ok(!isComplete(ch));
  ch = applyAnswer(ch, true);
  assert.ok(isComplete(ch));
  assert.equal(newChallenge('settings', normalizeSettings()).needed, 5);
  const practice = applyAnswer(applyAnswer(newChallenge('practice', normalizeSettings()), false), true);
  assert.ok(!isComplete(practice), 'practice never completes');
});

test('stats per topic and per day', () => {
  let st = base();
  st = { ...st, ...recordStats(st, 'u1.symmetry', true, NOON) };
  st = { ...st, ...recordStats(st, 'u1.symmetry', false, NOON) };
  assert.deepEqual(st.stats['u1.symmetry'], { tries: 2, right: 1 });
  assert.deepEqual(st.daily, { day: today(NOON), answered: 2, right: 1 });
  st = { ...st, ...recordStats(st, 'u2.remainder', true, NOON + 24 * 3600_000) };
  assert.equal(st.daily.answered, 1, 'new day starts a new count');
});

test('return URL only ever points at YouTube', () => {
  assert.equal(safeYouTubeUrl('https://www.youtube.com/watch?v=abc'), 'https://www.youtube.com/watch?v=abc');
  assert.equal(safeYouTubeUrl('https://youtu.be/abc'), 'https://youtu.be/abc');
  assert.equal(safeYouTubeUrl('https://evil.example/https://www.youtube.com'), 'https://www.youtube.com/');
  assert.equal(safeYouTubeUrl('javascript:alert(1)'), 'https://www.youtube.com/');
  assert.equal(safeYouTubeUrl('https://www.youtube.com/shorts/xyz'), 'https://www.youtube.com/', 'never back into Shorts');
  assert.equal(safeYouTubeUrl(''), 'https://www.youtube.com/');
});

test('clock formatting', () => {
  assert.equal(formatClock(65_000), '1:05');
  assert.equal(formatClock(0), '0:00');
  assert.equal(formatClock(-5), '0:00');
  assert.equal(formatClock(20 * 60_000), '20:00');
});
