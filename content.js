// Runs inside YouTube. YouTube changes pages without reloading, so Chrome's redirect
// rules never see a click into Shorts. This script watches the address itself.
(() => {
  const lockUrl = (mode, to) =>
    chrome.runtime.getURL(`lock.html?mode=${mode}&to=${encodeURIComponent(to || location.href)}`);

  let state = { blockAll: true, unlockedUntil: 0 };
  let timer = null;
  let leaving = false;

  const isShorts = (path = location.pathname) => path === '/shorts' || path.startsWith('/shorts/');
  const locked = () => state.blockAll && Date.now() >= state.unlockedUntil;

  function go(mode, to) {
    if (leaving) return;
    leaving = true;
    // Stop any video so it doesn't keep playing during the redirect.
    document.querySelectorAll('video').forEach((v) => {
      try { v.pause(); } catch { /* ignore */ }
    });
    location.replace(lockUrl(mode, to));
  }

  function enforce() {
    if (isShorts()) return go('shorts');
    if (locked()) return go('unlock');
  }

  function scheduleRelock() {
    clearTimeout(timer);
    if (!state.blockAll) return;
    const wait = state.unlockedUntil - Date.now();
    if (wait > 0) timer = setTimeout(enforce, Math.min(wait + 200, 2 ** 31 - 1));
  }

  async function refresh() {
    try {
      const got = await chrome.storage.local.get(['settings', 'unlockedUntil']);
      state = {
        blockAll: !(got.settings && got.settings.blockAllYouTube === false),
        unlockedUntil: got.unlockedUntil || 0,
      };
    } catch {
      // The extension was reloaded or removed; this old copy of the script can't do anything.
      return;
    }
    enforce();
    scheduleRelock();
  }

  // Clicks on a Shorts link: catch them before YouTube's router does.
  document.addEventListener(
    'click',
    (e) => {
      const a = e.target && e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      let url;
      try { url = new URL(a.href, location.href); } catch { return; }
      if (/(^|\.)youtube\.com$/.test(url.hostname) && isShorts(url.pathname)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        go('shorts', url.href);
      }
    },
    true,
  );

  // YouTube's own navigation events, plus a slow poll as a safety net.
  window.addEventListener('yt-navigate-start', enforce, true);
  window.addEventListener('yt-navigate-finish', enforce, true);
  window.addEventListener('popstate', enforce, true);
  let lastHref = location.href;
  setInterval(() => {
    if (location.href !== lastHref) {
      lastHref = location.href;
      enforce();
    }
  }, 500);

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && (changes.settings || changes.unlockedUntil)) refresh();
    });
  } catch {
    /* ignore */
  }

  refresh();
})();
