import { loadState, save, onChange, isExtension } from './src/storage.js';
import { normalizeSettings, loosens, formatClock } from './src/logic.js';
import { UNITS } from './src/math/bank.js';

const $ = (id) => document.getElementById(id);
const form = $('form');
let state;
let gateTimer;

const BLURBS = {
  u1: 'End behaviour, turning points, zeros and their order, finite differences, symmetry, transformations.',
  u2: 'Remainder and factor theorems, division, solving cubics, families of polynomials, inequalities.',
  u3: 'Asymptotes, holes, intercepts, behaviour near asymptotes, rational equations and inequalities.',
  u4: 'Radians, exact values with CAST, reciprocal ratios, sinusoid features, arc length, angular velocity.',
};

function gateOpen() {
  return Date.now() < state.settingsOpenUntil;
}

function drawGate() {
  const gate = $('gate');
  clearInterval(gateTimer);
  if (gateOpen()) {
    const tick = () => {
      const ms = state.settingsOpenUntil - Date.now();
      if (ms <= 0) return drawGate();
      gate.innerHTML = `<p><span class="open">Settings are open</span> for ${formatClock(ms)}. Any change saves right away.</p>`;
    };
    tick();
    gateTimer = setInterval(tick, 1000);
  } else {
    gate.innerHTML = `<p>Settings are locked. Stricter changes still save right away. Anything that loosens the lock needs ${state.settings.settingsQuestions} questions first.</p><a class="btn ghost small" href="lock.html?mode=settings">Answer questions to unlock settings</a>`;
  }
}

function fill() {
  const s = state.settings;
  $('units').innerHTML = UNITS.map((u, i) => `
    <label class="unit">
      <input type="checkbox" name="units" value="${u.id}" ${s.units.includes(u.id) ? 'checked' : ''}>
      <span><b>Unit ${i + 1}: ${u.title}</b><span class="small">${BLURBS[u.id] || ''} ${u.generators.length} question types.</span></span>
    </label>`).join('');
  form.scope.value = s.blockAllYouTube ? 'all' : 'shorts';
  for (const k of ['questionsPerUnlock', 'minutesPerUnlock', 'unlocksPerDay', 'settingsQuestions']) form[k].value = s[k];

  const tries = Object.values(state.stats).reduce((a, x) => a + x.tries, 0);
  const right = Object.values(state.stats).reduce((a, x) => a + x.right, 0);
  $('statsLine').textContent = tries
    ? `${tries} questions answered so far, ${Math.round((right / tries) * 100)}% right.`
    : 'No questions answered yet.';
}

function readForm() {
  const units = [...form.querySelectorAll('input[name="units"]:checked')].map((i) => i.value);
  return normalizeSettings({
    units,
    blockAllYouTube: form.scope.value === 'all',
    questionsPerUnlock: form.questionsPerUnlock.value,
    minutesPerUnlock: form.minutesPerUnlock.value,
    unlocksPerDay: form.unlocksPerDay.value,
    settingsQuestions: form.settingsQuestions.value,
  });
}

function message(text, kind) {
  const el = $('saved');
  el.textContent = text;
  el.className = `msg ${kind}`;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const picked = [...form.querySelectorAll('input[name="units"]:checked')];
  if (picked.length === 0) {
    message('Pick at least one unit.', 'bad');
    return;
  }
  const next = readForm();
  if (!gateOpen() && loosens(state.settings, next)) {
    message(`That loosens the lock. Answer ${state.settings.settingsQuestions} questions to unlock settings first.`, 'bad');
    return;
  }
  await save({ settings: next });
  state.settings = next;
  fill();
  drawGate();
  message('Saved.', 'ok');
});

$('extPage').addEventListener('click', () => {
  if (isExtension && chrome.tabs) chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` });
});

$('resetStats').addEventListener('click', async () => {
  if (!confirm('Reset every topic score and today’s count? This can’t be undone.')) return;
  await save({ stats: {}, daily: null });
  state.stats = {};
  fill();
  message('Stats reset.', 'ok');
});

async function init() {
  state = await loadState();
  if (new URLSearchParams(location.search).get('welcome') === '1') $('welcome').hidden = false;
  fill();
  drawGate();
}

// Settings unlocked (or changed) in another tab: pick it up without a reload.
onChange(async (keys) => {
  if (!keys.some((k) => ['settings', 'settingsOpenUntil', 'stats'].includes(k))) return;
  const fresh = await loadState();
  const settingsChanged = JSON.stringify(fresh.settings) !== JSON.stringify(state.settings);
  state = fresh;
  if (settingsChanged || keys.includes('stats')) fill();
  drawGate();
});

init();
