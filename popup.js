import { loadState, save, extensionUrl } from './src/storage.js';
import { unlocksLeft, formatClock, today } from './src/logic.js';

const $ = (id) => document.getElementById(id);
let state;
let timer;

function open(path) {
  const url = extensionUrl(path);
  if (typeof chrome !== 'undefined' && chrome.tabs) chrome.tabs.create({ url });
  else location.href = path;
  window.close();
}

function button(label, onClick, ghost = false) {
  const b = document.createElement('button');
  b.className = `btn${ghost ? ' ghost' : ''}`;
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

function draw() {
  const s = state.settings;
  const now = Date.now();
  const left = unlocksLeft(state, now);
  const open_ = s.blockAllYouTube && state.unlockedUntil > now;
  const box = $('buttons');
  box.innerHTML = '';

  if (!s.blockAllYouTube) {
    $('status').textContent = 'Shorts only';
    $('sub').textContent = 'Shorts are blocked. The rest of YouTube is open.';
  } else if (open_) {
    $('status').textContent = `Open ${formatClock(state.unlockedUntil - now)}`;
    $('sub').textContent = 'YouTube locks again when this reaches zero.';
    box.append(button('Lock YouTube now', async () => {
      await save({ unlockedUntil: 0 });
      state.unlockedUntil = 0;
      draw();
    }));
  } else {
    $('status').textContent = 'Locked';
    $('sub').textContent = left > 0
      ? `${left} of ${s.unlocksPerDay} unlocks left today. Each one is ${s.questionsPerUnlock} questions for ${s.minutesPerUnlock} minutes.`
      : s.unlocksPerDay === 0 ? 'YouTube stays locked all day.' : 'No unlocks left today.';
    if (left > 0) box.append(button('Answer questions to unlock', () => open('lock.html?mode=unlock')));
  }
  box.append(button('Practise questions', () => open('lock.html?mode=practice'), true));
  box.append(button('Settings', () => open('options.html'), true));

  const d = state.daily && state.daily.day === today() ? state.daily : null;
  $('today').textContent = d && d.answered
    ? `Today: ${d.answered} answered, ${Math.round((d.right / d.answered) * 100)}% right.`
    : 'No questions answered yet today.';
}

async function init() {
  state = await loadState();
  draw();
  clearInterval(timer);
  timer = setInterval(() => {
    if (state.settings.blockAllYouTube && state.unlockedUntil > Date.now() - 1000) draw();
  }, 1000);
}

init();
