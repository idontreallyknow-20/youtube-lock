// The rules of the lock, as pure functions so they can be tested without a browser.

export const DEFAULT_SETTINGS = {
  units: ['u1', 'u2', 'u3', 'u4'],
  questionsPerUnlock: 3,
  minutesPerUnlock: 20,
  unlocksPerDay: 3, // 0 means YouTube stays locked all day
  blockAllYouTube: true, // false = only Shorts are blocked
  settingsQuestions: 5,
};

export const LIMITS = {
  questionsPerUnlock: [1, 10],
  minutesPerUnlock: [5, 60],
  unlocksPerDay: [0, 10],
  settingsQuestions: [3, 10],
};

/** Wrong answers add a question, but never more than this many extra. */
export const MAX_PENALTY = 3;
/** How long settings stay editable after solving the settings questions. */
export const SETTINGS_WINDOW_MS = 10 * 60_000;

export function today(now = Date.now()) {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Fill in missing settings and clamp numbers to their allowed range. */
export function normalizeSettings(raw = {}) {
  const s = { ...DEFAULT_SETTINGS, ...raw };
  for (const [key, [lo, hi]] of Object.entries(LIMITS)) {
    const v = Math.round(Number(s[key]));
    s[key] = Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : DEFAULT_SETTINGS[key];
  }
  const known = DEFAULT_SETTINGS.units;
  s.units = Array.isArray(s.units) ? s.units.filter((u) => known.includes(u)) : known.slice();
  if (s.units.length === 0) s.units = known.slice();
  s.blockAllYouTube = s.blockAllYouTube !== false;
  return s;
}

/** Changes that make the lock weaker. Only these need the settings questions. */
export function loosens(before, after) {
  return (
    after.questionsPerUnlock < before.questionsPerUnlock ||
    after.minutesPerUnlock > before.minutesPerUnlock ||
    after.unlocksPerDay > before.unlocksPerDay ||
    (before.blockAllYouTube && !after.blockAllYouTube) ||
    after.settingsQuestions < before.settingsQuestions
  );
}

export function isLocked(state, now = Date.now()) {
  return state.settings.blockAllYouTube && now >= (state.unlockedUntil || 0);
}

export function unlocksUsed(state, now = Date.now()) {
  const u = state.unlocksToday;
  return u && u.day === today(now) ? u.count : 0;
}

export function unlocksLeft(state, now = Date.now()) {
  return Math.max(0, state.settings.unlocksPerDay - unlocksUsed(state, now));
}

/** How many correct answers a challenge needs before it pays out. */
export function baseNeeded(mode, settings) {
  if (mode === 'settings') return settings.settingsQuestions;
  if (mode === 'practice') return Infinity;
  return settings.questionsPerUnlock;
}

export function newChallenge(mode, settings) {
  const needed = baseNeeded(mode, settings);
  return { mode, needed, base: needed, done: 0, current: null, lastId: null };
}

/** Record one answer. Right: one step closer. Wrong: one more question (capped). */
export function applyAnswer(ch, ok) {
  if (ok) return { ...ch, done: ch.done + 1 };
  if (!Number.isFinite(ch.needed)) return ch;
  return { ...ch, needed: Math.min(ch.needed + 1, ch.base + MAX_PENALTY) };
}

export function isComplete(ch) {
  return Number.isFinite(ch.needed) && ch.done >= ch.needed;
}

/** Open YouTube: returns the state fields to write. */
export function grantUnlock(state, now = Date.now()) {
  if (unlocksLeft(state, now) <= 0) return null;
  return {
    unlockedUntil: now + state.settings.minutesPerUnlock * 60_000,
    unlocksToday: { day: today(now), count: unlocksUsed(state, now) + 1 },
  };
}

/** Update per-topic and per-day stats after an answer. */
export function recordStats(state, genId, ok, now = Date.now()) {
  const stats = { ...(state.stats || {}) };
  const s = stats[genId] || { tries: 0, right: 0 };
  stats[genId] = { tries: s.tries + 1, right: s.right + (ok ? 1 : 0) };
  const d = today(now);
  const prev = state.daily && state.daily.day === d ? state.daily : { day: d, answered: 0, right: 0 };
  return { stats, daily: { day: d, answered: prev.answered + 1, right: prev.right + (ok ? 1 : 0) } };
}

/** Only send people back to YouTube itself, never somewhere a URL fragment made up. */
export function safeYouTubeUrl(raw) {
  try {
    const u = new URL(raw);
    const okHost = /^(www\.|m\.)?youtube\.com$|^youtu\.be$/.test(u.hostname);
    if ((u.protocol === 'https:' || u.protocol === 'http:') && okHost && !u.pathname.startsWith('/shorts')) {
      return u.href;
    }
  } catch {
    /* fall through */
  }
  return 'https://www.youtube.com/';
}

export function formatClock(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
