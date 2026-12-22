# YouTube Lock (Chrome extension)

Blocks YouTube Shorts everywhere, always. Locks the rest of YouTube until you answer Grade 12 Advanced Functions (MHF4U) questions, then opens it for a set time and locks it again by itself.

- **Questions from Units 1 to 4:** Polynomial Functions, Polynomial Equations and Inequalities, Rational Functions, Trig Functions in Radians. 31 question types, generated fresh each time from random numbers, so they don't repeat.
- **Default rules:** 3 questions opens YouTube for 20 minutes, 3 times a day. A wrong answer shows the full worked solution and adds one more question (at most 3 extra).
- **It learns your weak spots.** Topics you miss come up more often, and the lock screen lists your three weakest topics and your accuracy per unit.
- **Settings fight back.** Making the lock stricter saves right away. Anything that loosens it (more minutes, fewer questions, Shorts-only) needs 5 questions answered first.
- Blocks YouTube videos embedded on other sites while locked. YouTube Music (music.youtube.com) is left alone.

Type answers how you'd write them: `5/4`, `-3`, `5pi/6`, `sqrt(3)/2`, `(4, 3)`, `-2, 1, 3`. As you type, the box shows how it's reading your answer, so a typo doesn't cost you.

## Install in Chrome (2 minutes)

1. Download this repo (green **Code** button, **Download ZIP**) and unzip it. Then open Chrome and go to **chrome://extensions** (type it into the address bar).
2. Switch on **Developer mode** (top right).
3. Click **Load unpacked** (top left).
4. Pick the folder you downloaded this repo into, then **Select Folder**.
5. A settings tab opens. Tick the units your class has covered and click **Save settings**. Settings stay open for 15 minutes after installing, so set things up now.
6. Click the puzzle-piece icon in Chrome's toolbar and **pin** YouTube Lock (the pixel heart).

### Lock it down properly

- **Incognito:** on chrome://extensions, click **Details** under YouTube Lock and switch on **Allow in Incognito**. Otherwise an incognito window skips the lock.
- **Edge:** if you also use Edge, do the same steps at **edge://extensions** (Developer mode is bottom left there). The lock only covers the browser it's installed in.
- Chrome may show a "Disable developer mode extensions" message when it starts. Click the **X** to dismiss it, not **Disable**.

## Using it

- Go to YouTube: you land on the lock screen. Answer the questions and it sends you back to the video you were trying to open.
- The toolbar icon shows the time left, and has **Lock YouTube now** if you finish early.
- **Practise questions** (toolbar icon, or the link under the lock screen) drills questions without unlocking anything. It still updates your weak topics.

## For developers

```bash
node --test
```

Runs 43 tests: every question type is generated 500 times and checked for readable output and a self-consistent answer, plus the lock rules.

```bash
node tools/serve.mjs
```

Previews the pages at http://localhost:4178/lock.html in a normal tab (state lives in localStorage there). `node tools/make-icons.mjs` redraws the icons.

| Path | What it does |
|---|---|
| `background.js` | Keeps Chrome's redirect rules in sync with the lock, relocks tabs when time runs out |
| `content.js`, `content.css` | Inside YouTube: catches Shorts navigation and hides Shorts shelves |
| `lock.html/js/css` | The question screen |
| `options.*`, `popup.*` | Settings page and toolbar popup |
| `src/logic.js` | Lock rules (unlocks, limits, penalties, stats) |
| `src/math/units/u1.js` to `u4.js` | Question generators, one file per unit |
| `src/math/answer.js` | Reads typed answers without `eval` |

Adding Units 5 to 7 later: copy a unit file, write generators with `make(rng)` returning `{ prompt, answer, solution }`, and add it to `src/math/bank.js`. The tests pick it up automatically.

## Who made this

Joseph Leung, a student founder in Ontario, Canada. More of my projects: [idontreallyknow-20.github.io](https://idontreallyknow-20.github.io/)
