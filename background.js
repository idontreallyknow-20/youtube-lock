// Keeps Chrome's redirect rules in step with the lock state, and relocks YouTube tabs
// the moment an unlock runs out.

import { loadState } from './src/storage.js';
import { isLocked } from './src/logic.js';

export const RULE = { SHORTS: 1, YOUTUBE: 2, YOUTU_BE: 3, EMBEDS: 4, NOCOOKIE: 5, SHORTS_EMBED: 6 };
const ALL_RULE_IDS = Object.values(RULE);
const YT_TABS = [
  '*://www.youtube.com/*',
  '*://m.youtube.com/*',
  '*://youtube.com/*',
  '*://youtu.be/*',
  '*://*.youtube-nocookie.com/*',
];

function lockPage(mode) {
  // \0 is the whole original URL; the lock page reads it from the fragment to send you back.
  return `chrome-extension://${chrome.runtime.id}/lock.html?mode=${mode}#\\0`;
}

const redirect = (id, priority, mode, regexFilter) => ({
  id,
  priority,
  action: { type: 'redirect', redirect: { regexSubstitution: lockPage(mode) } },
  condition: { regexFilter, resourceTypes: ['main_frame'] },
});

export function buildRules(locked) {
  const rules = [
    // Always on: Shorts, opened directly or embedded in another site.
    redirect(RULE.SHORTS, 2, 'shorts', '^https?://(www\\.|m\\.)?youtube\\.com/shorts(/.*)?$'),
    {
      id: RULE.SHORTS_EMBED,
      priority: 2,
      action: { type: 'block' },
      condition: { regexFilter: '^https?://(www\\.|m\\.)?youtube\\.com/shorts(/.*)?$', resourceTypes: ['sub_frame'] },
    },
  ];
  if (locked) {
    rules.push(
      redirect(RULE.YOUTUBE, 1, 'unlock', '^https?://(www\\.|m\\.)?youtube\\.com(/.*)?$'),
      redirect(RULE.YOUTU_BE, 1, 'unlock', '^https?://youtu\\.be(/.*)?$'),
      // The privacy-mode player works as a full page too, so it gets locked like YouTube itself.
      redirect(RULE.NOCOOKIE, 1, 'unlock', '^https?://([a-z0-9-]+\\.)?youtube-nocookie\\.com(/.*)?$'),
      {
        // Videos embedded in other sites.
        id: RULE.EMBEDS,
        priority: 1,
        action: { type: 'block' },
        condition: { requestDomains: ['youtube.com', 'youtube-nocookie.com'], resourceTypes: ['sub_frame'] },
      },
    );
  }
  return rules;
}

async function doSync(relock) {
  const state = await loadState();
  const now = Date.now();
  const locked = isLocked(state, now);
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: ALL_RULE_IDS,
    addRules: buildRules(locked),
  });
  await chrome.alarms.clear('relock');
  if (state.settings.blockAllYouTube && state.unlockedUntil > now) {
    chrome.alarms.create('relock', { when: state.unlockedUntil + 250 });
  }
  if (locked && relock) await relockTabs();
}

// Run syncs one after another so two storage changes can't interleave their rule updates.
let queue = Promise.resolve();
function sync({ relock = false } = {}) {
  queue = queue
    .then(() => doSync(relock))
    .catch((e) => console.error('YouTube Lock: could not update rules', e));
  return queue;
}

async function relockTabs() {
  const tabs = await chrome.tabs.query({ url: YT_TABS });
  for (const tab of tabs) {
    if (!tab.url || tab.url.startsWith('chrome-extension://')) continue;
    const to = encodeURIComponent(tab.url);
    chrome.tabs.update(tab.id, { url: chrome.runtime.getURL(`lock.html?mode=unlock&to=${to}`) });
  }
}

chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === 'install') {
    // First run: settings are open so you can pick your units without answering anything.
    await chrome.storage.local.set({ settingsOpenUntil: Date.now() + 15 * 60_000 });
    chrome.tabs.create({ url: chrome.runtime.getURL('options.html?welcome=1') });
  }
  await sync({ relock: true });
});

chrome.runtime.onStartup.addListener(() => sync({ relock: true }));

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'relock') sync({ relock: true });
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.settings || changes.unlockedUntil) sync({ relock: true });
});

// Service workers can be restarted at any time; make sure rules are right when we wake.
sync();
