import { loadState, save, onChange, isExtension } from './src/storage.js';
import {
  newChallenge, applyAnswer, isComplete, grantUnlock, recordStats, unlocksLeft, unlocksUsed,
  isLocked, safeYouTubeUrl, formatClock, SETTINGS_WINDOW_MS, MAX_PENALTY, today,
} from './src/logic.js';
import { pickNext, build, weakest, UNITS, unitTitle } from './src/math/bank.js';
import { check, evaluate, splitList, HINTS } from './src/math/answer.js';
import { answerText } from './src/math/display.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const MODE = ['unlock', 'shorts', 'practice', 'settings'].includes(params.get('mode')) ? params.get('mode') : 'unlock';
// Where to send you afterwards: ?to= from the content script, or #url from Chrome's redirect rule.
// The fragment holds the original URL as-is (not encoded), so it must not be decoded again:
// a stray % in a real YouTube link would throw and leave a blank page.
const TARGET = safeYouTubeUrl(params.get('to') || location.hash.slice(1));

let state;
let challengeKey;
let challenge;
let question;
let selected = null; // multiple choice index
let answered = false;
let practiceStreak = 0;
let clockTimer = null;

const HEART = [
  '.XX.XX.',
  'XXXXXXX',
  'XXXXXXX',
  '.XXXXX.',
  '..XXX..',
  '...X...',
];
function heartSvg(cls) {
  const rects = [];
  HEART.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === 'X') rects.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`);
  }));
  return `<svg class="heart ${cls}" viewBox="0 0 7 6" aria-hidden="true">${rects.join('')}</svg>`;
}

function renderHearts(popIndex = -1) {
  const el = $('hearts');
  if (!Number.isFinite(challenge.needed)) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.innerHTML = Array.from({ length: challenge.needed }, (_, i) => {
    const cls = [i < challenge.done ? 'full' : '', i >= challenge.base && i >= challenge.done ? 'extra' : '', i === popIndex ? 'pop' : '']
      .filter(Boolean).join(' ');
    return heartSvg(cls);
  }).join('');
  el.setAttribute('aria-label', `${challenge.done} of ${challenge.needed} answered correctly`);
}

function renderToday() {
  const d = state.daily && state.daily.day === today() ? state.daily : { answered: 0, right: 0 };
  const parts = [`Today: ${d.answered} answered, ${d.right} right`];
  if (state.settings.blockAllYouTube) parts.push(`${unlocksUsed(state)} of ${state.settings.unlocksPerDay} unlocks used`);
  $('today').textContent = parts.join('. ');
}

function renderStudy() {
  const weak = weakest(state.stats, 3);
  $('weak').innerHTML = weak
    .map((w) => `<li>${w.topic}<span class="small">${unitTitle(w.unit)}. ${w.right} of ${w.tries} right</span></li>`)
    .join('');
  $('weakEmpty').hidden = weak.length > 0;
  $('units').innerHTML = UNITS.filter((u) => state.settings.units.includes(u.id))
    .map((u, i) => {
      let tries = 0; let right = 0;
      for (const g of u.generators) {
        const s = state.stats[g.id];
        if (s) { tries += s.tries; right += s.right; }
      }
      const pct = tries ? Math.round((right / tries) * 100) : 0;
      return `<li>Unit ${UNITS.indexOf(u) + 1}: ${u.title} <span class="small">${tries ? `${pct}% of ${tries}` : 'not started'}</span><div class="bar"><i style="width:${pct}%"></i></div></li>`;
    })
    .join('');
  $('study').hidden = false;
}

function setStatus(title, lede, actions = []) {
  $('title').textContent = title;
  document.title = title;
  $('lede').textContent = lede;
  const box = $('actions');
  box.innerHTML = '';
  for (const a of actions) {
    const el = document.createElement(a.href ? 'a' : 'button');
    el.className = `btn${a.ghost ? ' ghost' : ''}`;
    el.textContent = a.label;
    if (a.href) el.href = a.href;
    if (a.onClick) el.addEventListener('click', a.onClick);
    box.append(el);
  }
  box.hidden = actions.length === 0;
}

function stopClock() {
  clearInterval(clockTimer);
  clockTimer = null;
}

/** Decide what this page is for right now and draw the top of it. Returns true if a question should show. */
function renderStatus() {
  stopClock();
  const s = state.settings;
  const now = Date.now();
  const open = s.blockAllYouTube && state.unlockedUntil > now;
  const left = unlocksLeft(state, now);
  const minutes = `${s.minutesPerUnlock} minute${s.minutesPerUnlock === 1 ? '' : 's'}`;
  const rule = `A wrong answer adds one more (up to ${MAX_PENALTY} extra).`;

  if (MODE === 'practice') {
    setStatus('Practice', 'Nothing unlocks here. Every answer still counts toward your weak topics.');
    return true;
  }

  if (MODE === 'settings') {
    if (now < state.settingsOpenUntil) {
      setStatus('Settings are open', `You can change settings for ${formatClock(state.settingsOpenUntil - now)} more.`, [
        { label: 'Open settings', href: 'options.html' },
      ]);
      return false;
    }
    setStatus('Settings are locked', `Answer ${challenge.needed} questions to change settings for 10 minutes. Making the lock stricter never needs this. ${rule}`);
    return true;
  }

  if (MODE === 'shorts') {
    if (!s.blockAllYouTube || open) {
      const tail = open ? ` YouTube itself is open for ${formatClock(state.unlockedUntil - now)} more.` : '';
      setStatus('Shorts are blocked', `They stay blocked even while YouTube is open.${tail}`, [
        { label: 'Go to YouTube home', href: 'https://www.youtube.com/' },
      ]);
      if (open) tickClock('Shorts are blocked', 'They stay blocked even while YouTube is open. YouTube itself is open for ', ' more.');
      return false;
    }
    if (left === 0) {
      setStatus('Shorts are blocked', `So is the rest of YouTube: all ${s.unlocksPerDay} unlocks are used for today. Practice still counts.`, [
        { label: 'Practise instead', href: 'lock.html?mode=practice' },
      ]);
      return false;
    }
    setStatus('Shorts are blocked', `They stay blocked even while YouTube is open. To open the rest of YouTube for ${minutes}, answer ${challenge.needed} questions. ${rule}`);
    return true;
  }

  // MODE === 'unlock'
  if (!s.blockAllYouTube) {
    setStatus('YouTube is not locked', 'The lock is set to block Shorts only. Change that in settings.', [
      { label: 'Go to YouTube', href: TARGET },
    ]);
    return false;
  }
  if (open) {
    setStatus('YouTube is open', '', [{ label: 'Back to YouTube', href: TARGET }]);
    tickClock('YouTube is open', 'Open for ', ' more. After that it locks again by itself.');
    return false;
  }
  if (left === 0) {
    const none = s.unlocksPerDay === 0;
    setStatus(
      none ? 'YouTube is locked today' : 'No unlocks left today',
      none
        ? 'Unlocks per day is set to 0, so YouTube stays locked. Practice still counts toward your weak topics.'
        : `You've used all ${s.unlocksPerDay} unlocks. YouTube opens again tomorrow. Practice still counts toward your weak topics.`,
      [{ label: 'Practise instead', href: 'lock.html?mode=practice' }],
    );
    return false;
  }
  setStatus('YouTube is locked', `Answer ${challenge.needed} Advanced Functions questions to open it for ${minutes}. ${rule}`);
  return true;
}

function tickClock(title, before, after = '') {
  const draw = () => {
    const ms = state.unlockedUntil - Date.now();
    if (ms <= 0) {
      stopClock();
      refresh();
      return;
    }
    $('lede').textContent = `${before}${formatClock(ms)}${after}`;
  };
  draw();
  clockTimer = setInterval(draw, 1000);
}

// ---------- the question card ----------

function renderQuestion() {
  const card = $('card');
  card.hidden = false;
  answered = false;
  selected = null;
  $('feedback').hidden = true;
  $('feedback').innerHTML = '';
  $('hint').textContent = '';
  $('hint').classList.remove('warn');
  $('readBack').textContent = '';
  $('check').hidden = false;
  $('check').disabled = false;

  const unitNo = UNITS.findIndex((u) => u.id === question.unit) + 1;
  $('qmeta').innerHTML = `Unit ${unitNo}: ${unitTitle(question.unit)}. <b>${question.topic}</b>`;
  $('prompt').innerHTML = question.prompt;

  const area = $('answerArea');
  const spec = question.answer;
  if (spec.type === 'mc') {
    area.innerHTML = `<div class="choices" role="radiogroup" aria-label="Choices">${spec.choices
      .map((c, i) => `<button type="button" class="choice" role="radio" aria-checked="false" data-i="${i}"><span class="key">${i + 1}</span><span>${c}</span></button>`)
      .join('')}</div>`;
    area.querySelectorAll('.choice').forEach((btn) => {
      btn.addEventListener('click', () => choose(Number(btn.dataset.i)));
    });
    $('hint').textContent = 'Pick one. Keys 1 to 4 work too.';
    area.querySelector('.choice').focus({ preventScroll: true });
  } else {
    const prefix = question.answerPrefix ? `<span class="prefix">${question.answerPrefix}</span>` : '';
    area.innerHTML = `<div class="answer-line">${prefix}<input id="answer" class="answer-input" type="text" spellcheck="false" autocapitalize="off" aria-label="Your answer" placeholder="${spec.type === 'point' ? '(x, y)' : spec.type === 'set' ? 'a, b, c' : 'your answer'}"></div>`;
    $('hint').textContent = question.hint || HINTS[spec.type];
    const input = $('answer');
    input.addEventListener('input', () => showReadBack(input.value));
    input.focus({ preventScroll: true });
  }
}

/** Show what the checker will read, so "5pi6" typos get caught before they cost a question. */
function showReadBack(text) {
  const out = $('readBack');
  if (!text.trim()) { out.textContent = ''; return; }
  const type = question.answer.type;
  let vals;
  if (type === 'set') vals = splitList(text).map(evaluate);
  else if (type === 'point') vals = text.replace(/[()]/g, '').split(',').map(evaluate);
  else vals = [evaluate(text)];
  if (vals.some(Number.isNaN)) { out.textContent = 'can’t read that yet'; return; }
  const shown = vals.map((v) => (Number.isInteger(v) ? String(v) : String(Math.round(v * 1000) / 1000)).replace('-', '−'));
  out.textContent = type === 'point' ? `reads as (${shown.join(', ')})` : `reads as ${shown.join(', ')}`;
}

function choose(i) {
  if (answered) return;
  selected = i;
  document.querySelectorAll('.choice').forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.i) === i)));
}

async function submit() {
  if (answered) return next();
  const spec = question.answer;
  const input = spec.type === 'mc' ? selected : $('answer').value;
  if (spec.type === 'mc' && selected == null) {
    warn('Pick an answer first.');
    return;
  }
  const result = check(spec, input);
  if (result.reason === 'empty' || result.reason === 'unreadable') {
    warn(`Can’t read that answer. ${question.hint || HINTS[spec.type]}`);
    return;
  }
  answered = true;
  const ok = result.ok;
  const before = challenge.needed;
  challenge = applyAnswer(challenge, ok);
  challenge.current = { ...challenge.current, answered: true };
  Object.assign(state, recordStats(state, question.id, ok));
  if (MODE === 'practice') practiceStreak = ok ? practiceStreak + 1 : 0;
  await persist();

  showFeedback(ok, before);
  renderHearts(ok ? challenge.done - 1 : -1);
  renderToday();
  renderStudy();

  if (isComplete(challenge)) await payout();
}

function warn(text) {
  const h = $('hint');
  h.textContent = text;
  h.classList.add('warn');
}

function showFeedback(ok, neededBefore) {
  const spec = question.answer;
  if (spec.type === 'mc') {
    document.querySelectorAll('.choice').forEach((b) => {
      const i = Number(b.dataset.i);
      b.disabled = true;
      if (i === spec.correct) b.classList.add('is-right');
      else if (i === selected) b.classList.add('is-wrong');
    });
  } else {
    $('answer').readOnly = true;
  }
  $('readBack').textContent = '';
  $('hint').textContent = '';

  const fb = $('feedback');
  const lines = [];
  if (ok) {
    lines.push('<p class="verdict ok">Correct.</p>');
    lines.push(`<details><summary class="small">See the working</summary><div class="solution">${question.solution}</div></details>`);
  } else {
    lines.push(`<p class="verdict bad">Not quite. The answer is ${answerText(spec)}.</p>`);
    lines.push(`<div class="solution">${question.solution}</div>`);
    if (Number.isFinite(challenge.needed)) {
      lines.push(
        challenge.needed > neededBefore
          ? '<p class="penalty">One more question added.</p>'
          : '<p class="penalty">You’re at the most extra questions, so none added this time.</p>',
      );
    }
  }
  if (MODE === 'practice') {
    $('streak').hidden = false;
    $('streak').textContent = practiceStreak > 1 ? `${practiceStreak} right in a row.` : '';
  }
  if (!isComplete(challenge)) lines.push('<button type="button" class="btn" id="nextBtn">Next question</button>');
  fb.innerHTML = lines.join('');
  fb.hidden = false;
  $('check').hidden = true;
  const nextBtn = $('nextBtn');
  if (nextBtn) {
    nextBtn.addEventListener('click', next);
    nextBtn.focus({ preventScroll: true });
  }
}

async function next() {
  question = pickNext({ units: state.settings.units, stats: state.stats, lastId: question.id });
  challenge = { ...challenge, current: { id: question.id, seed: question.seed, answered: false }, lastId: question.id };
  await persist();
  renderQuestion();
  $('card').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function persist() {
  const challenges = { ...state.challenges, [challengeKey]: challenge };
  state.challenges = challenges;
  await save({ challenges, stats: state.stats, daily: state.daily });
}

async function payout() {
  $('card').hidden = true;
  if (MODE === 'settings') {
    state.settingsOpenUntil = Date.now() + SETTINGS_WINDOW_MS;
    state.challenges = { ...state.challenges, settings: null };
    await save({ settingsOpenUntil: state.settingsOpenUntil, challenges: state.challenges });
    setStatus('Settings are open', 'You have 10 minutes to change them.', [{ label: 'Open settings', href: 'options.html' }]);
    setTimeout(() => { location.href = 'options.html'; }, 900);
    return;
  }
  const grant = grantUnlock(state);
  state.challenges = { ...state.challenges, unlock: null };
  if (!grant) {
    await save({ challenges: state.challenges });
    refresh();
    return;
  }
  Object.assign(state, grant);
  await save({ ...grant, challenges: state.challenges });
  const until = new Date(grant.unlockedUntil).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const dest = MODE === 'shorts' ? 'https://www.youtube.com/' : TARGET;
  setStatus('YouTube is open', `Until ${until}. Then it locks again by itself.`, [{ label: 'Go to YouTube', href: dest }]);
  await waitForRulesCleared();
  setTimeout(() => { location.href = dest; }, 700);
}

/** The background worker removes the redirect rule a moment after we save. Don't race it. */
async function waitForRulesCleared() {
  if (!isExtension || !chrome.declarativeNetRequest) return;
  for (let i = 0; i < 20; i++) {
    const rules = await chrome.declarativeNetRequest.getDynamicRules();
    if (!rules.some((r) => r.id === 2)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
}

// ---------- setup ----------

function loadChallenge() {
  challengeKey = MODE === 'shorts' ? 'unlock' : MODE;
  const saved = state.challenges[challengeKey];
  const fresh = newChallenge(challengeKey, state.settings);
  // Keep a half-done challenge across reloads, unless the settings behind it changed.
  challenge = saved && saved.base === fresh.base && saved.mode === fresh.mode ? saved : fresh;
  if (!Number.isFinite(fresh.needed)) {
    challenge = { ...fresh, ...(saved || {}), needed: Infinity, base: Infinity };
  }
  const cur = challenge.current;
  if (cur && !cur.answered) {
    try {
      question = build(cur.id, cur.seed);
      if (!state.settings.units.includes(question.unit)) question = null;
    } catch {
      question = null;
    }
  } else question = null;
  if (!question) {
    question = pickNext({ units: state.settings.units, stats: state.stats, lastId: challenge.lastId });
    challenge = { ...challenge, current: { id: question.id, seed: question.seed, answered: false }, lastId: question.id };
  }
}

async function refresh() {
  state = await loadState();
  loadChallenge();
  const ask = renderStatus();
  renderHearts();
  renderToday();
  renderStudy();
  if (ask) {
    await persist();
    renderQuestion();
  } else {
    $('card').hidden = true;
    $('hearts').hidden = true;
  }
  $('practiceLink').hidden = MODE === 'practice';
}

$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  submit();
});

document.addEventListener('keydown', (e) => {
  if (!question || question.answer.type !== 'mc' || answered) return;
  if (e.target instanceof HTMLInputElement) return;
  const n = Number(e.key);
  if (n >= 1 && n <= question.answer.choices.length) {
    e.preventDefault();
    choose(n - 1);
  } else if (e.key === 'Enter' && selected != null) {
    e.preventDefault();
    submit();
  }
});

// Another tab unlocked or changed settings: redraw, but never mid-answer.
onChange((keys) => {
  if (keys.some((k) => ['settings', 'unlockedUntil', 'settingsOpenUntil'].includes(k)) && !answered) refresh();
});

// If YouTube is already open (say, a stale lock tab), say so instead of asking questions.
refresh().then(() => {
  if (MODE === 'unlock' && !isLocked(state) && params.get('auto') === '1') location.href = TARGET;
});
