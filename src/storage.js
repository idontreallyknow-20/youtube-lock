// chrome.storage.local when running as the extension; localStorage when a page is opened
// on its own (the preview server), so the lock screen can be designed and tested in any tab.

import { normalizeSettings } from './logic.js';

const hasChrome = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
const PREFIX = 'ytlock:';

export async function load(keys) {
  if (hasChrome) return chrome.storage.local.get(keys);
  const out = {};
  for (const k of keys) {
    try {
      const raw = localStorage.getItem(PREFIX + k);
      if (raw != null) out[k] = JSON.parse(raw);
    } catch {
      /* storage blocked or corrupt: treat as empty */
    }
  }
  return out;
}

export async function save(obj) {
  if (hasChrome) return chrome.storage.local.set(obj);
  for (const [k, v] of Object.entries(obj)) {
    try {
      localStorage.setItem(PREFIX + k, JSON.stringify(v));
    } catch {
      /* ignore */
    }
  }
}

export function onChange(cb) {
  if (hasChrome) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local') cb(Object.keys(changes));
    });
  } else {
    window.addEventListener('storage', (e) => {
      if (e.key && e.key.startsWith(PREFIX)) cb([e.key.slice(PREFIX.length)]);
    });
  }
}

export const STATE_KEYS = ['settings', 'unlockedUntil', 'unlocksToday', 'stats', 'daily', 'challenges', 'settingsOpenUntil'];

/** Everything the pages need, with settings normalized. */
export async function loadState() {
  const raw = await load(STATE_KEYS);
  return {
    settings: normalizeSettings(raw.settings),
    unlockedUntil: raw.unlockedUntil || 0,
    unlocksToday: raw.unlocksToday || null,
    stats: raw.stats || {},
    daily: raw.daily || null,
    challenges: raw.challenges || {},
    settingsOpenUntil: raw.settingsOpenUntil || 0,
  };
}

export function extensionUrl(path) {
  return hasChrome && chrome.runtime?.getURL ? chrome.runtime.getURL(path) : path;
}

export const isExtension = Boolean(hasChrome);
