// End-to-end check in real Chrome: loads the extension into a throwaway headless profile and
// confirms the redirect rules install and actually send YouTube URLs to the lock page.
//   node tools/e2e.mjs
// Uses the DevTools pipe and Extensions.loadUnpacked, because current Chrome ignores --load-extension.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const profile = mkdtempSync(join(process.env.E2E_TMP || tmpdir(), 'ytlock-e2e-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(CHROME, [
  '--headless=new',
  '--remote-debugging-pipe',
  '--enable-unsafe-extension-debugging',
  `--user-data-dir=${profile}`,
  '--no-first-run',
  '--no-default-browser-check',
  'about:blank',
], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

// ---- CDP over the pipe: messages are JSON separated by NUL bytes ----
const toChrome = chrome.stdio[3];
const fromChrome = chrome.stdio[4];
let nextId = 0;
const pending = new Map();
const listeners = [];
let buf = '';
fromChrome.on('data', (chunk) => {
  buf += chunk.toString('utf8');
  let i;
  while ((i = buf.indexOf('\0')) !== -1) {
    const msg = JSON.parse(buf.slice(0, i));
    buf = buf.slice(i + 1);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else if (msg.method) {
      listeners.forEach((l) => l(msg));
    }
  }
});
function send(method, params = {}, sessionId, timeoutMs = 15000) {
  const id = ++nextId;
  toChrome.write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0');
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout: ${method}`)), timeoutMs);
    pending.set(id, (msg) => {
      clearTimeout(t);
      if (msg.error) reject(new Error(`${method}: ${msg.error.message}`));
      else resolve(msg.result);
    });
  });
}
async function evaluate(sessionId, expression) {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
  return res.result.value;
}

let failures = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!cond) failures++;
};
async function waitFor(fn, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      const v = await fn();
      if (v) return v;
    } catch { /* not ready yet */ }
    await sleep(200);
  }
  return null;
}
const targets = async () => (await send('Target.getTargets')).targetInfos;

try {
  // Chrome drops messages sent before it has finished starting; wait until it answers.
  const version = await waitFor(() => send('Browser.getVersion', {}, undefined, 1000), 20000);
  ok(Boolean(version), `Chrome is up (${version ? version.product : 'no answer'})`);
  const { id: extId } = await send('Extensions.loadUnpacked', { path: ROOT }, undefined, 60000);
  ok(Boolean(extId), `extension loads (id ${extId})`);

  const sw = await waitFor(async () => (await targets()).find((t) => t.type === 'service_worker' && t.url.startsWith(`chrome-extension://${extId}/`)));
  ok(Boolean(sw), 'service worker starts');
  const { sessionId: swSession } = await send('Target.attachToTarget', { targetId: sw.targetId, flatten: true });
  const rules = () => evaluate(swSession, 'chrome.declarativeNetRequest.getDynamicRules()');

  // First install is slow on some machines, so allow it a while.
  const locked = await waitFor(async () => ((await rules()).length === 6 ? await rules() : null), 30000);
  ok(Boolean(locked), `6 redirect/block rules installed while locked`);

  async function landsOn(url) {
    const { targetId } = await send('Target.createTarget', { url });
    const final = await waitFor(async () => {
      const t = (await targets()).find((x) => x.targetId === targetId);
      return t && t.url.startsWith('chrome-extension://') ? t.url : null;
    }, 6000);
    const t = (await targets()).find((x) => x.targetId === targetId);
    await send('Target.closeTarget', { targetId });
    return final || (t && t.url);
  }

  const base = `chrome-extension://${extId}/lock.html`;
  const watch = await landsOn('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  ok(watch?.startsWith(`${base}?mode=unlock#https://www.youtube.com/watch?v=dQw4w9WgXcQ`), `watch page goes to the lock screen with its return URL\n        ${watch}`);
  const shorts = await landsOn('https://www.youtube.com/shorts/abc123');
  ok(shorts?.startsWith(`${base}?mode=shorts`), `Shorts go to the Shorts screen\n        ${shorts}`);
  const mobile = await landsOn('https://m.youtube.com/');
  ok(mobile?.startsWith(`${base}?mode=unlock`), `m.youtube.com is locked\n        ${mobile}`);
  const bare = await landsOn('https://youtube.com/feed/subscriptions');
  ok(bare?.startsWith(`${base}?mode=unlock`), `youtube.com without www is locked\n        ${bare}`);
  const nocookie = await landsOn('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  ok(nocookie?.startsWith(`${base}?mode=unlock`), `youtube-nocookie.com player is locked\n        ${nocookie}`);
  const short = await landsOn('https://youtu.be/dQw4w9WgXcQ');
  ok(short?.startsWith(`${base}?mode=unlock`), `youtu.be links are locked\n        ${short}`);

  // The lock page itself loads and shows a question, then unlock through the real UI state.
  const { targetId: lockTab } = await send('Target.createTarget', { url: `${base}?mode=unlock` });
  const { sessionId: pageSession } = await send('Target.attachToTarget', { targetId: lockTab, flatten: true });
  const prompt = await waitFor(() => evaluate(pageSession, `(() => { const p = document.getElementById('prompt'); return p && p.textContent.length > 5 && !document.getElementById('card').hidden ? p.textContent : null })()`));
  ok(Boolean(prompt), `lock page shows a question: "${(prompt || '').slice(0, 70)}"`);
  // A stray % in the original link used to crash the page before it drew anything.
  const { targetId: pctTab } = await send('Target.createTarget', { url: `${base}?mode=unlock#https://www.youtube.com/watch?v=a%zz&t=5%` });
  const { sessionId: pctSession } = await send('Target.attachToTarget', { targetId: pctTab, flatten: true });
  const pct = await waitFor(() => evaluate(pctSession, `(() => { const p = document.getElementById('prompt'); return p && p.textContent.length > 5 ? true : null })()`));
  ok(Boolean(pct), 'lock page survives a malformed % in the return URL');
  await send('Target.closeTarget', { targetId: pctTab });
  const pageErrors = await evaluate(pageSession, `document.getElementById('title').textContent`);
  ok(pageErrors === 'YouTube is locked', `lock page title reads "${pageErrors}"`);

  // Answer every question correctly by rebuilding it from the saved seed, like a student would type it.
  const unlocked = await waitFor(() => evaluate(pageSession, `(async () => {
    const { build } = await import('./src/math/bank.js');
    const canon = (s) => s.type === 'num' ? String(s.value) : s.type === 'set' ? s.values.join(', ') : s.type === 'point' ? '(' + s.value[0] + ', ' + s.value[1] + ')' : s.correct;
    for (let i = 0; i < 8; i++) {
      if (document.getElementById('title').textContent === 'YouTube is open') return true;
      const nb = document.getElementById('nextBtn');
      if (nb) { nb.click(); await new Promise(r => setTimeout(r, 300)); }
      const { challenges } = await chrome.storage.local.get('challenges');
      const cur = challenges.unlock && challenges.unlock.current;
      if (!cur) { await new Promise(r => setTimeout(r, 300)); continue; }
      const q = build(cur.id, cur.seed);
      const a = canon(q.answer);
      if (q.answer.type === 'mc') document.querySelectorAll('.choice')[a].click();
      else { const inp = document.getElementById('answer'); inp.value = a; inp.dispatchEvent(new Event('input', { bubbles: true })); }
      document.getElementById('form').requestSubmit();
      await new Promise(r => setTimeout(r, 400));
    }
    return document.getElementById('title').textContent === 'YouTube is open';
  })()`), 15000);
  ok(Boolean(unlocked), 'answering 3 questions correctly opens YouTube');

  const openRules = await waitFor(async () => ((await rules()).length === 2 ? await rules() : null));
  ok(openRules && openRules.every((r) => r.id === 1 || r.id === 6), 'while open, only the 2 Shorts rules remain');
  const shortsOpen = await landsOn('https://www.youtube.com/shorts/abc123');
  ok(shortsOpen?.startsWith(`${base}?mode=shorts`), 'Shorts stay blocked while YouTube is open');

  // Inside real YouTube (needs internet): an in-page jump to Shorts, the way YouTube's own
  // links work, must still end on the Shorts screen.
  if (!process.env.E2E_OFFLINE) {
    const { targetId: ytTab } = await send('Target.createTarget', { url: 'https://www.youtube.com/' });
    const { sessionId: ytSession } = await send('Target.attachToTarget', { targetId: ytTab, flatten: true });
    const loaded = await waitFor(() => evaluate(ytSession, `document.readyState !== 'loading' && location.hostname`), 20000);
    if (loaded === 'www.youtube.com') {
      await sleep(1500);
      await evaluate(ytSession, `history.pushState({}, '', '/shorts/abc123'); true`).catch(() => null);
      const spa = await waitFor(async () => {
        const t = (await targets()).find((x) => x.targetId === ytTab);
        return t && t.url.startsWith(`${base}?mode=shorts`) ? t.url : null;
      }, 6000);
      ok(Boolean(spa), 'in-page navigation to Shorts on real YouTube is caught by the content script');
    } else {
      console.log(`SKIP  real YouTube did not load (${loaded}); no internet?`);
    }
    await send('Target.closeTarget', { targetId: ytTab });
  }

  const stored = await evaluate(swSession, `chrome.storage.local.get(['unlockedUntil', 'unlocksToday'])`);
  const mins = Math.round((stored.unlockedUntil - Date.now()) / 60000);
  ok(mins >= 19 && mins <= 20 && stored.unlocksToday.count === 1, `unlock lasts 20 minutes and counts 1 of 3 (got ${mins} min, ${stored.unlocksToday.count})`);

  // Running out of time locks everything again.
  await evaluate(swSession, `chrome.storage.local.set({ unlockedUntil: Date.now() - 1 })`);
  const relocked = await waitFor(async () => ((await rules()).length === 6 ? true : null), 20000);
  ok(Boolean(relocked), 'when time runs out, all 6 rules come back');
  if (!relocked) {
    const now = await evaluate(swSession, `chrome.storage.local.get(['unlockedUntil', 'settings']).then((s) => ({ ...s, now: Date.now() }))`);
    console.log('        rules now:', JSON.stringify((await rules()).map((r) => r.id)), 'state:', JSON.stringify(now));
  }
  await send('Target.closeTarget', { targetId: lockTab });

  // Popup and settings pages load without errors.
  for (const page of ['popup.html', 'options.html']) {
    const { targetId } = await send('Target.createTarget', { url: `chrome-extension://${extId}/${page}` });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const h1 = await waitFor(() => evaluate(sessionId, `(() => { const h = document.querySelector('h1'); return h && h.textContent.trim() ? h.textContent.trim() : null })()`));
    ok(Boolean(h1), `${page} renders ("${h1}")`);
    await send('Target.closeTarget', { targetId });
  }
} catch (e) {
  console.log(`FAIL  ${e.message}`);
  failures++;
} finally {
  // Close Chrome properly; on Windows, killing just the parent leaves its helper processes running.
  await send('Browser.close', {}, undefined, 3000).catch(() => {});
  await sleep(1000);
  if (process.platform === 'win32') spawn('taskkill', ['/pid', String(chrome.pid), '/T', '/F'], { stdio: 'ignore' });
  else chrome.kill();
  await sleep(1000);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome may still hold files */ }
}

console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
