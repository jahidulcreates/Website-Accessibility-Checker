# Website Accessibility Checker: The Complete Beginner's Guide

This guide explains the whole project from zero. You don't need to know
React, Express or Playwright before reading it. Read it top to bottom the
first time. After that, use the table of contents to jump around.

## Table of contents

1. [What the project does](#1-what-the-project-does)
2. [Words you need to know](#2-words-you-need-to-know)
3. [The big picture](#3-the-big-picture)
4. [Folder structure](#4-folder-structure)
5. [Install and run it](#5-install-and-run-it)
6. [What happens when you click "Scan"](#6-what-happens-when-you-click-scan)
7. [Backend (server) explained file by file](#7-backend-server-explained-file-by-file)
8. [API routes](#8-api-routes)
9. [The six accessibility rules](#9-the-six-accessibility-rules)
10. [Score and grade](#10-score-and-grade)
11. [Exporting to PDF and CSV](#11-exporting-to-pdf-and-csv)
12. [Security](#12-security)
13. [Frontend (client) explained file by file](#13-frontend-client-explained-file-by-file)
14. [Accessibility of the app itself](#14-accessibility-of-the-app-itself)
15. [How Playwright is used](#15-how-playwright-is-used)
16. [Tests](#16-tests)
17. [How to add a new rule](#17-how-to-add-a-new-rule)
18. [Project history](#18-project-history)
19. [Known limitations](#19-known-limitations)
20. [Common problems and fixes](#20-common-problems-and-fixes)
21. [Deploying to Render](#21-deploying-to-render)

---

## 1. What the project does

You type the address of a web page (for example `https://example.com`). The
app opens that page in a hidden browser, checks it for accessibility
problems, and shows you a report:

- a **score** from 0 to 100 and a **grade** (A to F)
- a list of **rules** (things it checked), each marked Passed, Failed,
  Needs review or Could not run
- every **issue** it found, with the exact HTML element, why it is a
  problem, and **how to fix it**
- buttons to **download the report** as a PDF or a CSV (spreadsheet) file

The checks follow **WCAG 2.2, Level A and AA**. WCAG is the international
standard for making websites usable by people with disabilities.

## 2. Words you need to know

| Word | Meaning |
| --- | --- |
| **Accessibility (a11y)** | Making websites usable for everyone, including blind people using screen readers, people who can't use a mouse, people with low vision or color blindness. |
| **WCAG** | Web Content Accessibility Guidelines. The official rule book from the W3C. Version 2.2 is the latest. |
| **Success criterion** | One numbered rule in WCAG, like `1.1.1 Non-text Content`. |
| **Level A / AA / AAA** | How strict a criterion is. A is the minimum, AA is what most laws require, AAA is the strictest. This project checks A and AA. |
| **Screen reader** | Software that reads the screen out loud for blind users (NVDA, JAWS, VoiceOver). |
| **Frontend / client** | The part you see in the browser. Here: a React app in `client/`. |
| **Backend / server** | The part that runs on a computer and does the heavy work. Here: an Express app in `server/`. |
| **API** | The set of URLs the frontend calls to ask the backend for something. |
| **Route / endpoint** | One URL of the API, for example `POST /api/scan`. |
| **HTTP method** | The type of request. `GET` reads something, `POST` sends data. |
| **JSON** | A text format for data: `{ "url": "https://example.com" }`. |
| **Status code** | A number the server sends back. 200 = OK, 400 = your request is wrong, 500 = server broke. |
| **Node.js** | Lets you run JavaScript outside the browser. The server runs on it. |
| **npm** | Node's package manager. Installs libraries listed in `package.json`. |
| **Express** | A small Node library for building web servers and APIs. |
| **React** | A library for building user interfaces out of "components". |
| **Component** | A reusable piece of UI written as a JavaScript function, like `ScanForm`. |
| **State** | Data a component remembers, like "is it loading?". Changing state redraws the UI. |
| **Vite** | The tool that runs the React app during development and builds it for production. |
| **Playwright** | A library that controls a real browser from code. We use it to open the page we scan. |
| **Headless Chromium** | Chrome without a window. It loads pages like normal Chrome but you don't see it. |
| **DOM** | The tree of HTML elements the browser builds from a page. Rules inspect it. |
| **CSS selector** | A short path that points to one element, like `body > div > p:nth-of-type(2)`. |
| **Vitest** | The test runner used on both server and client. |
| **SSRF** | Server-Side Request Forgery. An attack where someone tricks the server into loading private addresses. We block it (see [Security](#12-security)). |
| **CORS** | A browser rule that decides which websites may call our API. |

## 3. The big picture

```
 ┌──────────────────────────┐         ┌───────────────────────────────────┐
 │  Browser (you)           │         │  Server (Node.js + Express)       │
 │                          │         │  port 3001                        │
 │  React app (Vite)        │  HTTP   │                                   │
 │  http://localhost:5173   │ ──────► │  /api/scan  ──► scanner.js        │
 │                          │  JSON   │                   │               │
 │  - ScanForm              │ ◄────── │                   ▼               │
 │  - ReportSummary         │         │           Playwright + Chromium   │
 │  - RuleList / RuleItem   │         │           opens the target page   │
 │  - IssueItem             │         │                   │               │
 │  - ExportButtons         │         │                   ▼               │
 └──────────────────────────┘         │           ruleEngine.js runs      │
                                      │           6 rules in /rules       │
                                      │                   │               │
                                      │                   ▼               │
                                      │           report.js: score,       │
                                      │           grade, sorting          │
                                      │                                   │
                                      │  /api/export/csv ──► toCsv.js     │
                                      │  /api/export/pdf ──► reportHtml + │
                                      │                      renderPdf    │
                                      └───────────────────────────────────┘
```

Two separate programs run at the same time:

1. **Server** on port **3001**. It owns the hidden browser and does all the
   checking.
2. **Client** on port **5173**. It shows the form and the report.

When the client calls `/api/...`, Vite forwards (proxies) the request to the
server on port 3001. That is set up in `client/vite.config.js`.

### Tech stack

| Part | Tool | Version (from package.json) |
| --- | --- | --- |
| Runtime | Node.js | 20 or newer |
| Server framework | Express | 5 |
| Browser automation | Playwright (Chromium) | 1.65 |
| Server config | dotenv | reads `.env` |
| Cross-origin | cors | |
| Frontend | React | 19 |
| Dev server / build | Vite | 8 |
| Tests (both) | Vitest | 4 (server), 5 (client) |
| Server HTTP tests | supertest | |
| Client UI tests | React Testing Library + jsdom | |
| Run both at once | concurrently | root `package.json` |

## 4. Folder structure

```
Website-Accessibility-Checker/
├── package.json            root scripts: install-all, dev, test, build, start
├── README.md               short setup guide
├── docs/
│   └── PROJECT_GUIDE.md    this file
│
├── server/                 BACKEND
│   ├── package.json        server dependencies and scripts
│   ├── .env.example        copy to .env: PORT, CLIENT_ORIGIN, limits, timeouts
│   ├── README.md           API reference
│   ├── comparison/
│   │   ├── self-audit.js   checks our own UI with our rules and axe-core
│   │   └── results/
│   │       └── self-audit.md   the latest self-audit report
│   ├── src/
│   │   ├── index.js        starts the browser and the server
│   │   ├── app.js          Express app: middleware, routes, client files in production
│   │   ├── config.js       timeouts and other settings from env variables
│   │   ├── browser.js      starts/stops the shared Chromium, relaunches it after a crash
│   │   ├── networkGuard.js proxy that blocks requests to private addresses
│   │   ├── limits.js       at most N scans / PDFs at once (semaphore)
│   │   ├── scanner.js      opens a page, checks the response, runs rules
│   │   ├── ruleEngine.js   loads rule files, runs them safely
│   │   ├── report.js       score, grade, status, sorting
│   │   ├── validateUrl.js  blocks bad and private URLs
│   │   ├── errors.js       HttpError class (error + status code)
│   │   ├── rules/          one file per accessibility rule
│   │   │   ├── color-contrast.js
│   │   │   ├── form-label.js
│   │   │   ├── heading-structure.js
│   │   │   ├── html-lang.js
│   │   │   ├── image-alt.js
│   │   │   └── link-text.js
│   │   ├── utils/
│   │   │   └── contrast.js color math from WCAG
│   │   └── export/
│   │       ├── validateReport.js  checks the body + builds filenames
│   │       ├── toCsv.js           report -> CSV text
│   │       ├── reportHtml.js      report -> printable HTML
│   │       └── renderPdf.js       HTML -> PDF with Playwright
│   └── tests/              21 test files, 144 tests
│       └── fixtures/sampleReport.js   fake report for export tests
│
└── client/                 FRONTEND
    ├── package.json
    ├── index.html          the single HTML page, has <div id="root">
    ├── vite.config.js      proxy /api -> server, test settings
    └── src/
        ├── main.jsx        mounts <App /> into #root
        ├── App.jsx         main component, calls /api/health and /api/scan
        ├── App.css         all styles
        ├── components/
        │   ├── ScanForm.jsx
        │   ├── ReportSummary.jsx
        │   ├── ExportButtons.jsx
        │   ├── RuleList.jsx
        │   ├── RuleItem.jsx
        │   ├── IssueItem.jsx
        │   └── ScanWarnings.jsx
        └── tests/
            ├── App.test.jsx   18 UI tests
            ├── mockReport.js  fake report so tests don't need the server
            └── setup.js       adds extra matchers like toBeInTheDocument
```

## 5. Install and run it

You need **Node.js 20+**. Check with `node -v`.

### First time setup (about 5 minutes)

Run these from the project root folder:

```bash
npm install                                   # installs "concurrently" for the root
npm run install-all                           # installs server and client libraries
cd server && npx playwright install chromium  # downloads the hidden browser (~150 MB)
cd ..
cp server/.env.example server/.env            # creates the settings file
```

On Windows PowerShell, use `copy server\.env.example server\.env` for the last line.

### Start the app

```bash
npm run dev
```

This starts both programs with `concurrently`:

- server: `Listening on port 3001, 6 rule(s) loaded`
- client: open **http://localhost:5173** in your browser

### Settings (`server/.env`)

| Name | Default | What it does |
| --- | --- | --- |
| `PORT` | `3001` | Port the server listens on |
| `CLIENT_ORIGIN` | `http://localhost:5173` | The only website allowed to call the API from a browser (CORS) |
| `MAX_CONCURRENT_SCANS` | `3` | Scans that may run at the same time. Extra ones wait up to 10 s, then get 503 |
| `MAX_CONCURRENT_PDFS` | `2` | PDF exports that may run at the same time. Same waiting rule |
| `SCAN_TIMEOUT_MS` | `15000` | Limit for a whole scan in milliseconds. After that: 504. The app shows it as "up to N seconds" |
| `NAV_TIMEOUT_MS` | `30000` | Limit for loading the page. Only matters when it is lower than `SCAN_TIMEOUT_MS` |
| `LOAD_WAIT_MS` | `10000` | After the HTML is ready, how long to wait for the page's `load` event (all scripts, styles, frames). The scan goes on without it after this |
| `NETWORK_IDLE_MS` | `5000` | Extra wait for the network to go quiet after that |
| `PDF_TIMEOUT_MS` | `15000` | Limit for each step of a PDF export |
| `CHROMIUM_NO_SANDBOX` | `false` | `true` starts Chromium with `--no-sandbox`. Needed on Render, leave it off on your own computer |
| `NODE_ENV` | not set | `production` makes the server serve `client/dist` too. Root `npm start` does this for you |

All of these are read in `src/config.js` (timeouts, sandbox) and
`src/limits.js` (concurrency). An empty, zero or broken value uses the default.

If you change `PORT`, start the client with `SERVER_PORT` set to the same
number so the Vite proxy points to it.

### All npm scripts

| Where | Command | What it does |
| --- | --- | --- |
| root | `npm run install-all` | `npm install` in server and client |
| root | `npm run dev` | Starts server and client together |
| root | `npm test` | Runs server tests, then client tests |
| root | `npm run build` | Production build: `npm ci` in server and client (dev dependencies too), builds the client, downloads the Chromium headless shell. Used by Render |
| root | `npm start` | Starts the server in production mode (`--production`): API and client on one port |
| server | `npm run dev` | `node --watch src/index.js`, restarts on file change |
| server | `npm start` | Starts the server once |
| server | `npm test` | `vitest run` |
| server | `npm run self-audit` | Checks our own UI, see [section 14](#14-accessibility-of-the-app-itself). Add `-- --build` to rebuild the client first |
| client | `npm run dev` | Vite dev server on port 5173 |
| client | `npm run build` | Builds the production files into `client/dist` |
| client | `npm run preview` | Serves the built files |
| client | `npm test` | `vitest run` |

## 6. What happens when you click "Scan"

Follow one scan from start to end. File names are in brackets.

1. **You type a URL and press Scan** (`ScanForm.jsx`). The form checks that
   it starts with `http://` or `https://`. If not, it shows an error and
   stops. Nothing is sent.
2. **The client sends a request** (`App.jsx`):
   `POST /api/scan` with body `{ "url": "https://example.com" }`.
   The screen shows "Scanning page, this can take up to 15 seconds...". The
   number comes from `GET /api/health`, which the client calls once when the
   page loads, so a server with `SCAN_TIMEOUT_MS=30000` makes it say 30.
3. **Vite forwards it** to `http://localhost:3001/api/scan`
   (`vite.config.js`).
4. **Express receives it** (`app.js`). The JSON body is parsed. Bodies over
   10 KB are rejected.
5. **The URL is checked** (`validateUrl.js`):
   - Is it a real URL with http or https?
   - Is it `localhost` or a private IP like `192.168.1.1`? Then reject.
   - Look up the domain name (DNS). Does it point to a private IP? Then reject.
6. **It waits for a free slot** (`limits.js`). At most 3 scans run at once.
   If none frees up within 10 seconds: error 503.
7. **The scan starts** (`scanner.js`):
   - A fresh, clean browser context is opened in the shared Chromium. Every
     request goes through the network guard, and images, fonts and media
     aren't downloaded.
   - The page is loaded until its HTML is ready (`domcontentloaded`), then
     we wait up to 10 more seconds for the `load` event (`LOAD_WAIT_MS`).
     Waiting for `load` alone took over 30 s on shops full of tracking
     scripts, so the scan no longer depends on it.
   - If the site answered with an error (403, 404, 500...), sent something
     that isn't HTML (a PDF, an image), or redirected to a private address,
     the scan stops with a clear error.
   - We wait up to 5 more seconds for the network to go quiet.
   - The elements are counted. Very large pages are refused (422), large
     ones get a lighter contrast check and a warning.
   - The page title is read.
   - The whole scan has a 15 second limit (`SCAN_TIMEOUT_MS`). After that: error 504.
8. **The rules run** (`ruleEngine.js`). Each of the 6 rules looks at the page
   and returns a list of issues. If one rule crashes, the others still run
   and the crash is recorded in `ruleErrors`.
9. **The report is built** (`report.js`): fix advice is added to every issue,
   each rule gets a status, the score and grade are calculated, rules and
   issues are sorted. Warnings about the scan go in `scanWarnings`.
10. **The browser context is closed** so nothing leaks between scans.
11. **The server sends back the report as JSON.**
12. **The client shows it** (`ScanWarnings.jsx`, `ReportSummary.jsx`,
    `RuleList.jsx`, `RuleItem.jsx`, `IssueItem.jsx`). Focus moves to the
    "Scan report" heading so keyboard and screen reader users land on the
    result. If something went wrong, it shows the server's message and a
    short hint instead.
13. **Optional: you click Download PDF or CSV** (`ExportButtons.jsx`). The
    client sends the report back to `/api/export/pdf` or `/api/export/csv`,
    gets a file, and the browser saves it. The page is not scanned again.

## 7. Backend (server) explained file by file

All server code uses **ES modules** (`import` / `export`), turned on by
`"type": "module"` in `server/package.json`.

### `src/index.js`: the starting point

Runs when you type `npm start`.

1. Loads `.env` (`import 'dotenv/config'`).
2. If started with `--production` (root `npm start` does this), sets
   `NODE_ENV=production`. Done in code because `NODE_ENV=production npm start`
   doesn't work on Windows.
3. Starts the shared Chromium browser (`launchBrowser()`).
4. Loads all rules once (`getRules()`), so a broken rule file stops the server
   at startup instead of during a scan.
5. Starts listening on `PORT` (Render sets it, locally 3001).
6. On Ctrl+C (`SIGINT`) or `SIGTERM`, closes the server and the browser
   cleanly.

### `src/app.js`: the Express app

`createApp()` builds and returns the app. It is a separate function so the
tests can create the app without starting a real server.

What it sets up, in order:

1. **CORS**: only `CLIENT_ORIGIN` may call the API from a browser on another
   address. The `Content-Disposition` header is exposed so the frontend can
   read the download file name. In production the client comes from the
   same address as the API, and browsers don't apply CORS to same-origin
   requests, so no other origin is allowed unless `CLIENT_ORIGIN` is set.
2. **JSON body parsers**:
   - `/api/export/*` accepts up to **2 MB** (a full report is big).
   - everything else accepts up to **10 KB** (a scan only sends a URL).
3. **The routes** (see [section 8](#8-api-routes)). The scan route checks the
   URL, then runs `scanUrl` inside the scan limiter. The PDF route runs
   `renderPdf` inside the PDF limiter (see `limits.js` below).
4. **Client files, production only** (`serveClient`). `client/dist` is
   served as static files. Any other `GET` that doesn't start with `/api`
   gets `client/dist/index.html`, so `/some/page` still opens the app. If
   `client/dist` doesn't exist, the server logs a warning and only the API
   works. `createApp({ clientDist })` lets the tests use a fake build.
5. **A 404 handler** for unknown URLs: `{ "error": "Not found" }`. Unknown
   `/api` routes always get this JSON, also in production.
6. **The error handler** (`errorHandler`), which turns any thrown error into
   a JSON response:
   - broken JSON → 400 `Invalid JSON body`
   - body too big → 413 with the limit
   - an `HttpError` → its own status and message
   - anything else → 500 `Internal server error` (the real error is logged
     to the console, never sent to the user)

Express 5 catches errors thrown inside `async` route handlers on its own, so
the routes don't need `try/catch`.

### `src/errors.js`: `HttpError`

```js
throw new HttpError(400, 'Invalid URL');
```

A normal JavaScript `Error` with a `status` number attached. Any code can
throw it, and the error handler sends that status and message to the client.

### `src/browser.js`: one shared browser

Starting Chromium takes about a second, so the server starts it **once** and
reuses it for every scan and every PDF.

- `launchBrowser()` starts the network guard (below), then Chromium with the
  guard as its proxy
- `getBrowser()` returns it (throws if it was never started). It is `async`:
  if Chromium crashed or was killed (for example out of memory on a small
  server), it starts a new one first, so only the scan that was running
  fails, not every scan until a restart. Parallel scans share one relaunch
- Chromium gets low-memory flags: `--disable-dev-shm-usage`, `--disable-gpu`,
  and `--no-sandbox` when `CHROMIUM_NO_SANDBOX=true`. `--no-zygote` was tried
  and removed: without the zygote every page process starts from scratch,
  which costs extra CPU, and on Render's free plan (0.1 CPU) even example.com
  timed out with it
- `getNetworkGuard()` returns the guard, the scanner uses it to explain
  blocked redirects
- `closeBrowser()` closes both

### `src/networkGuard.js`: blocking private addresses during a scan

`validateUrl.js` only checks the URL you typed. After that, the page itself
can still send the browser somewhere private: a redirect to
`http://127.0.0.1`, or an image, script or `fetch()` call to `192.168.1.1`.
Playwright's `page.route` can't stop this, because it never sees redirects.

So the server runs a small HTTP proxy on `127.0.0.1` (random port), and
Chromium sends **every** request through it:

- plain `http://` requests arrive as a full URL, and the guard forwards them
- `https://` and websockets arrive as `CONNECT host:port`, and the guard opens
  a tunnel (it never sees or changes the encrypted data)

For each one it looks up the host with DNS. If any address is private (same
ranges as `isPrivateIp`), it answers `403` and nothing is sent. Otherwise it
connects to **the address it just checked**. That stops DNS rebinding: a
domain that answers with a public IP for our check and `127.0.0.1` a moment
later for the browser.

If the name can't be looked up, or the site refuses the connection, the guard
just closes the connection. The browser then sees a normal connection error,
so the user gets "Could not connect to the site." and not a fake error page.

WebRTC can open UDP connections that skip a proxy, so Chromium is started
with `--force-webrtc-ip-handling-policy=disable_non_proxied_udp`.

`isAllowedUrl(url)` runs the same check without connecting. The scanner uses
it to explain errors and to count blocked requests.

Each scan opens its own **browser context**: like a fresh incognito window
with no cookies or history from other scans.

### `src/scanner.js`: running one scan

`scanUrl(url)`:

1. Records the start time.
2. Opens a new context.
3. Runs `inspectPage` inside a **15 second timeout** (`SCAN_TIMEOUT_MS`, `withTimeout` uses
   `Promise.race` between the real work and a timer).
4. Returns `url`, `scannedAt`, `durationMs` plus the report.
5. Always closes the context in `finally`, even after an error or timeout.

`inspectPage`, step by step:

1. **Guard the requests** (`guardRequests`). `context.route('**/*')` sees every
   request the page starts:
   - protocol not `http`, `https`, `data` or `blob` → aborted and counted
   - host is private (checked with the guard, one DNS lookup per host per
     scan, cached in a `Map`) → aborted and counted
   - resource type `image`, `media` or `font` → aborted, not counted. No rule
     needs the files. The `<img>` elements stay in the page, so `image-alt`
     still works, and the scan is faster and uses less memory.
   - anything else → continues

   `context.route` never sees redirects, so it can't stop a redirect to a
   private address. The network guard does that. The scanner only counts
   those blocked redirects, by checking every request that has
   `redirectedFrom()`.
2. **Load the page**: `page.goto(url, { waitUntil: 'load' })`.
3. **Check where the page ended up.** If the page itself was redirected to a
   blocked address → 400. This runs first, so the user doesn't get a network
   error or a scan of the guard's "Blocked" page.
4. **Check the response** (`checkResponse`): status 403/429, 404, other 4xx/5xx
   and a non-HTML content type each give a clear error. A PDF makes `goto`
   throw ("Download is starting"), so the scanner uses the main response
   it saw in the `response` event instead.
5. If `goto` failed with no response at all → 502 "Could not connect to the
   site."
6. `waitForLoadState('networkidle', { timeout: 5000 })`. Best effort: some
   pages keep making requests forever, so the error is ignored.
7. **Count the elements** with `document.getElementsByTagName('*').length`:
   - over **60,000** → 422, the page is too large
   - over **15,000** → still scanned, but `color-contrast` only checks the
     first **3,000** text elements, and a `large-page` warning is added
8. Reads `page.title()`, runs the rules (with `{ maxTextElements }` for large
   pages), builds the report.
9. Adds a `blocked-requests` warning with the count, if anything was blocked.

All errors use the existing `{ "error": "..." }` format. The full list is in
[Scan errors](#scan-errors).

### `src/limits.js`: how many scans run at once

Every scan holds a Chromium context, and every PDF prints a page. Too many at
once would make all of them slow and could use up the server's memory.

`createLimiter(max, waitMs)` is a tiny semaphore (no library):

- up to `max` tasks run at the same time
- extra tasks wait in line, in order
- a task that waited `waitMs` (10 seconds) without getting a slot is rejected
  with **503 "The server is busy, try again in a moment."**
- a finished or crashed task hands its slot straight to the next one

`getScanLimiter()` (default 3) and `getPdfLimiter()` (default 2) read
`MAX_CONCURRENT_SCANS` and `MAX_CONCURRENT_PDFS` from `.env` the first time
they're used. `app.js` wraps `scanUrl` and `renderPdf` in them. URL checks
happen **before** waiting, so a bad URL is rejected straight away, and the
15-second scan timeout starts only once the scan has a slot.

### `src/ruleEngine.js`: loading and running rules

- `loadRules()` reads every `.js` file in `src/rules/`, sorted
  alphabetically, imports it, and checks it with `checkRule()`. A rule must
  have `id`, `name`, `wcagCriterion`, `description`, `fix`, `helpUrl`, a
  `level` of `A` or `AA`, a valid `severity` and a `run` function. If not,
  the server refuses to start and tells you which file is wrong.
- `getRules()` loads the rules once and remembers them (caching).
- `runRules(page, rules, options)` runs each rule one after another and
  passes `options` to every `run(page, options)`. Today the only option is
  `maxTextElements`, which the scanner sets on large pages and only
  `color-contrast` reads; other rules ignore it. For each issue
  it fills in `ruleId`, and uses the rule's `wcagCriterion`, `level` and
  `severity` **unless the issue set its own**. A rule that throws is caught
  and added to `ruleErrors`; the scan carries on.

### `src/report.js`: score, status, sorting

`buildReport(rules, issues, ruleErrors)` returns `score`, `grade`, `summary`,
`rules` and `issues`. Details in [section 10](#10-score-and-grade).

Rule **status**:

| Status | When |
| --- | --- |
| `error` | The rule crashed |
| `passed` | No issues |
| `review` | Every issue is `needsReview` (the tool isn't sure) |
| `failed` | At least one real issue |

Sorting:

- rules: failed → review → error → passed (same status stays alphabetical)
- issues: critical → serious → moderate → minor (same severity stays in page
  order)

### `src/validateUrl.js`: URL safety

- `validateUrl(input)` checks the text: not empty, parses as a URL, protocol
  is http or https, host is not `localhost`, `*.localhost` or a private IP.
- `assertPublicHost(url)` looks up the domain with DNS and rejects it if any
  address is private. This stops tricks like a public domain name that points
  to `127.0.0.1`.
- `isPrivateIp(ip)` uses Node's `BlockList` with these ranges:
  `0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10`, `127.0.0.0/8`,
  `169.254.0.0/16`, `172.16.0.0/12`, `192.168.0.0/16`, `::`, `::1`,
  `fc00::/7`, `fe80::/10`.

### `src/utils/contrast.js`: color math

Pure functions, no browser needed, so they are easy to test.

| Function | Does |
| --- | --- |
| `parseColor(css)` | `"rgb(10,20,30)"`, `"rgba(...)"`, `"#abc"`, `"#aabbcc"`, `"transparent"` → `{ r, g, b, a }`, or `null` if unknown |
| `blend(fg, bg)` | Puts a see-through color on top of a solid one. 50% black on white = gray |
| `relativeLuminance(color)` | WCAG brightness formula, 0 (black) to 1 (white) |
| `rawContrastRatio(a, b)` | `(lighter + 0.05) / (darker + 0.05)`, not rounded. Used for pass/fail |
| `contrastRatio(a, b)` | Same, rounded to 2 decimals. Used for display |
| `isLargeText(px, weight)` | Large = 24px+, or 18.66px+ and bold (700+) |
| `requiredRatio(isLarge)` | 3 for large text, 4.5 for normal text |
| `toHex(color)` | `{ r:255, g:0, b:0 }` → `"#ff0000"` |

Why two ratio functions? Rounding 4.497 gives 4.5, which would wrongly pass.
So the decision uses the exact number, and only the display is rounded.

### `src/export/`: files for download

See [section 11](#11-exporting-to-pdf-and-csv).

## 8. API routes

Base URL in development: `http://localhost:3001` (or through the Vite proxy
at `http://localhost:5173`).

| Method | Route | Body | Returns | Used by |
| --- | --- | --- | --- | --- |
| `GET` | `/api/health` | none | `{ "status": "ok", "scanTimeoutMs": 15000 }` | `App.jsx` on page load, Render's health check |
| `POST` | `/api/scan` | `{ "url": "https://..." }` (max 10 KB) | The full report as JSON | `App.jsx` |
| `POST` | `/api/export/csv` | The report object (max 2 MB, max 1000 issues) | A `.csv` file | `ExportButtons.jsx` |
| `POST` | `/api/export/pdf` | The report object (max 2 MB, max 1000 issues) | A `.pdf` file | `ExportButtons.jsx` |
| any | anything else | | 404 `{ "error": "Not found" }` | |

### `GET /api/health`

```bash
curl http://localhost:3001/api/health
# {"status":"ok","scanTimeoutMs":15000}
```

### `POST /api/scan`

```bash
curl -X POST http://localhost:3001/api/scan \
  -H "Content-Type: application/json" \
  -d '{"url":"https://example.com"}'
```

Response (shortened):

```json
{
  "url": "https://example.com/",
  "scannedAt": "2026-11-10T09:00:00.000Z",
  "durationMs": 1830,
  "pageTitle": "Example Domain",
  "score": 95,
  "grade": "A",
  "summary": { "total": 1, "critical": 0, "serious": 1, "moderate": 0, "minor": 0, "needsReview": 0 },
  "rules": [
    {
      "id": "color-contrast",
      "name": "Color contrast",
      "wcagCriterion": "1.4.3",
      "level": "AA",
      "severity": "serious",
      "fix": "Make the text color darker ...",
      "helpUrl": "https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html",
      "status": "failed",
      "issueCount": 1
    }
  ],
  "issues": [
    {
      "ruleId": "color-contrast",
      "message": "Contrast ratio 2.85:1 is below the required 4.5:1",
      "selector": "body > div > p",
      "htmlSnippet": "<p style=\"color: #999\">Light text</p>",
      "wcagCriterion": "1.4.3",
      "level": "AA",
      "severity": "serious",
      "fix": "Darken the text or lighten the background until the contrast is at least 4.5:1.",
      "details": { "foreground": "#999999", "background": "#ffffff", "ratio": 2.85, "required": 4.5 }
    }
  ],
  "ruleErrors": [],
  "scanWarnings": []
}
```

#### Report fields

| Field | Meaning |
| --- | --- |
| `url` | The page that was scanned |
| `scannedAt` | When the scan started (ISO date) |
| `durationMs` | How long it took, in milliseconds |
| `pageTitle` | The page's `<title>` |
| `score` | 0 to 100 |
| `grade` | A, B, C, D or F |
| `summary` | Counts: `total`, one per severity, and `needsReview` |
| `rules` | One entry per rule that ran |
| `issues` | Every problem found |
| `ruleErrors` | Rules that crashed: `{ ruleId, message }` |
| `scanWarnings` | Things you should know about the scan. Always a list, empty when all went normally. See below |

#### Scan warnings

The report is still valid, but it is less complete than usual. The client
turns each warning into a sentence above the report.

| `type` | Other fields | When | Shown as |
| --- | --- | --- | --- |
| `large-page` | `elementCount`, `textElementLimit` (3000) | The page has more than 15,000 elements. Only the first 3,000 text elements were checked for contrast | "This page is large, so only the first 3,000 text elements were checked for contrast." |
| `blocked-requests` | `count` | The page tried to load something from a private, loopback or link-local address (or with an odd protocol), and it was blocked | "N requests to private addresses were blocked during the scan." |

```json
"scanWarnings": [
  { "type": "large-page", "elementCount": 26874, "textElementLimit": 3000 },
  { "type": "blocked-requests", "count": 2 }
]
```

Blocked images, fonts and media are **not** counted: they're skipped on
purpose for speed, on every scan.

#### Issue fields

| Field | Meaning |
| --- | --- |
| `ruleId` | Which rule found it |
| `message` | What is wrong, in plain words |
| `selector` | CSS selector that points to the element |
| `htmlSnippet` | The element's HTML, cut to 200 characters |
| `wcagCriterion` / `level` | The WCAG rule broken (can differ from the rule's default) |
| `severity` | `critical`, `serious`, `moderate` or `minor` |
| `fix` | How to fix it |
| `needsReview` | (optional) `true` if a person must check it by eye |
| `details` | (optional) extra data. Contrast issues put colors and ratio here |

#### Scan errors

All errors look like `{ "error": "message" }`.

| Status | Message | When |
| --- | --- | --- |
| 400 | `url is required`, `Invalid URL`, `Only http and https URLs are supported` | The URL itself is wrong |
| 400 | `Local and private addresses are not allowed` | The URL, or what its domain resolves to, is private |
| 400 | `Could not resolve <host>` | The domain doesn't exist |
| 400 | `The page redirected to a private address, which is not allowed.` | The page itself ended up on a private address after a redirect |
| 400 | `Invalid JSON body` | Broken JSON |
| 413 | `Request body is too large, the limit is 10 KB` | Body bigger than 10 KB |
| 415 | `This URL is not a web page (<content type>). Only HTML pages can be scanned.` | The URL is a PDF, an image, JSON... |
| 422 | `This page is too large to scan (over 60,000 elements).` | Too many elements to scan in time |
| 502 | `The site blocked our scanner (HTTP 403). Some sites don't allow automated visits.` | The site answered 403 or 429 (the real code is shown) |
| 502 | `The page was not found (HTTP 404). Check the URL.` | 404 |
| 502 | `The site returned an error (HTTP <code>).` | Any other 4xx or 5xx |
| 502 | `Could not connect to the site.` | No response: connection refused, a redirect to a domain that doesn't exist, a network error |
| 503 | `The server is busy, try again in a moment.` | 3 scans already running and no slot freed up within 10 seconds |
| 504 | `Scan timed out after 15s` | The scan took longer than `SCAN_TIMEOUT_MS` (15 s by default) |
| 500 | `Internal server error` | Something else broke on the server |

### `POST /api/export/csv` and `POST /api/export/pdf`

Send the exact report you got from `/api/scan`:

```bash
curl -X POST http://localhost:3001/api/export/csv \
  -H "Content-Type: application/json" \
  --data @report.json -o report.csv
```

Response headers:

- CSV: `Content-Type: text/csv; charset=utf-8`
- PDF: `Content-Type: application/pdf`
- both: `Content-Disposition: attachment; filename="accessibility-report-<hostname>-<YYYY-MM-DD>.<csv|pdf>"`

Export errors:

| Status | When |
| --- | --- |
| 400 | Broken JSON, or the body is not a report (missing `url`, `rules` or `summary`, or `issues` is not a list) |
| 413 | Body over 2 MB, or more than 1000 issues |
| 503 | PDF only: 2 PDFs already being made and no slot freed up within 10 seconds |
| 500 | The PDF could not be created |

## 9. The six accessibility rules

Each rule is one file in `server/src/rules/`. Most rules send a function into
the page with `page.evaluate(...)`. That function runs **inside the hidden
browser**, looks at the real DOM, and sends back a plain list of problems.
Because it runs in the browser, all helper functions must be written inside
it.

Every rule skips elements that are hidden (`checkVisibility()`) or inside
`aria-hidden="true"`, because screen readers don't read those.

Each issue gets a `selector` built by `selectorFor()`: it walks up from the
element, adding `tag:nth-of-type(n)` parts, and stops as soon as the path is
unique or it reaches an element with a unique `id`.

### Summary table

| id | Name | WCAG | Level | Default severity |
| --- | --- | --- | --- | --- |
| `color-contrast` | Color contrast | 1.4.3 | AA | serious |
| `form-label` | Form field labels | 4.1.2 | A | critical |
| `heading-structure` | Heading structure | 1.3.1 | A | moderate |
| `html-lang` | Page language | 3.1.1 | A | serious |
| `image-alt` | Image text alternatives | 1.1.1 | A | critical |
| `link-text` | Link text | 2.4.4 | A | moderate |

### `html-lang`: page language (WCAG 3.1.1)

**Why:** screen readers use `lang` to pick the right voice and pronunciation.

**Checks:** `<html>` has a `lang` attribute that isn't blank.

| Finds | Message |
| --- | --- |
| `<html>` | `<html> is missing a lang attribute` |
| `<html lang=" ">` | `<html> has an empty lang attribute` |

**Fix:** `<html lang="en">`.

### `image-alt`: image text alternatives (WCAG 1.1.1)

**Why:** blind users can't see images. `alt` text is read out instead.

**Checks:**

| Element | Problem | Severity |
| --- | --- | --- |
| `<img>` with no `alt` and no `aria-label`/`aria-labelledby` | `Image has no alt attribute` | critical |
| `<img alt="photo">` or `alt="IMG_2041.jpg"` (generic word or file name) | `Alt text "..." is probably not descriptive` | minor |
| `<input type="image">` with no alt | `Image button has no alt text` | critical |
| `<area href>` in an image map with no alt | `Image map area has no alt text` | critical |
| `<svg role="img">` with no `aria-label` and no `<title>` | `SVG image has no accessible name` | critical |
| other `role="img"` with no name | `Element with role="img" has no accessible name` | critical |

**Allowed:** `alt=""` on an `<img>` means "decoration, skip it". Images with
`role="presentation"` or `role="none"` are skipped.

### `form-label`: form field labels (WCAG 4.1.2)

**Why:** a screen reader user has to know what each field is for.

**Checks** every visible `input`, `select` and `textarea` (except hidden,
submit, reset, button and image inputs). A field counts as labelled if it has
any of:

- a `<label for="id">` or a wrapping `<label>` with real text (text of a
  `select` inside the label doesn't count)
- `aria-label`
- `aria-labelledby` pointing to an element with text
- `title`

| Problem | Severity | WCAG |
| --- | --- | --- |
| `aria-labelledby references a missing element` | critical | 4.1.2 |
| `Placeholder is used instead of a label` | serious | 3.3.2 |
| `Form field has no label` | critical | 4.1.2 |

### `heading-structure`: heading structure (WCAG 1.3.1)

**Why:** screen reader users jump between headings to skim a page, like a
table of contents.

**Checks** visible `h1`–`h6` and `role="heading" aria-level="n"`. A heading
with another role (like `<h2 role="presentation">`) is ignored.

| Problem | Severity | WCAG / Level |
| --- | --- | --- |
| `Page has no level 1 heading` | moderate | 1.3.1 / A |
| `Page has more than one level 1 heading` | minor | 1.3.1 / A |
| `Heading level skipped from h2 to h4` (going down more than one) | moderate | 1.3.1 / A |
| `Heading is empty` | serious | 2.4.6 / AA |

Going back up (h3 → h2) is fine. A heading counts as not empty if it has
text, `aria-label`, `aria-labelledby` text, or an image with alt text.

### `link-text`: link text (WCAG 2.4.4)

**Why:** screen reader users often list all links on a page. "Click here"
ten times tells them nothing.

**Checks** `a[href]` and `role="link"` elements (an `<a>` with
`role="button"` is skipped). It works out the **accessible name** in the same
order browsers do: `aria-labelledby` → `aria-label` → the text inside
(including image alt text and SVG titles) → `title`.

| Problem | Severity | WCAG |
| --- | --- | --- |
| `Link has no text` (for example an icon with no label) | serious | 4.1.2 |
| `Link text "Read more" doesn't describe where it goes` | moderate | 2.4.4 |

Vague words: `click here`, `here`, `click`, `read more`, `more`,
`learn more`, `link`, `this`, `go`, `details`. Case, punctuation and extra
spaces are ignored, so `"Read  more."` also matches. A vague visible text is
fine if `aria-label` or `aria-labelledby` gives a full description.

### `color-contrast`: color contrast (WCAG 1.4.3)

**Why:** light gray text on white is hard to read for people with low
vision, and for everyone in sunlight.

**Required ratio:** 4.5:1 for normal text, 3:1 for large text (24px+, or
18.66px+ bold).

This is the most complex rule. It works in four steps:

1. **Collect** (in the browser, `collectTextElements`): every visible element
   with its own text. For each one it records the text color, font size and
   weight, the combined `opacity` of the element and all its parents, and the
   background colors of the parents going up until it hits a solid one. A
   `<canvas>` trick turns any CSS color (`hsl()`, `red`, etc.) into `#rrggbb`
   or `rgba(...)` so the server only has to understand two formats.
   Skips: `script`, `style`, `aria-hidden`, disabled controls, invisible
   text, `font-size: 0`.
   On a large page (over 15,000 elements) the scanner passes
   `{ maxTextElements: 3000 }` and collecting stops after 3,000 text
   elements. The rest of the rule works the same.
2. **Check** (on the server, `checkCandidate`): starts with white, paints each
   background layer on top (outermost first), blends the text color (with
   opacity) over that, and calculates the ratio.
3. **Describe**: only for the first 50 failing elements, it goes back into the
   browser to build their selector and HTML snippet. The elements stayed in
   the browser thanks to `evaluateHandle`, so this is fast.
4. **Cap**: if more than 50 fail, one extra minor issue says
   `N more contrast issues were found but not listed`.

| Situation | Result |
| --- | --- |
| Ratio below required | `Contrast ratio 2.85:1 is below the required 4.5:1`, serious, with `details` (colors, ratio, required, font info) |
| Text over a `background-image` | `Text is over a background image, check contrast manually`, minor, `needsReview: true` |
| Color it can't read, or fully transparent text | skipped |

## 10. Score and grade

Code: `server/src/report.js`.

1. Start at **100**.
2. Each issue takes off points by severity:

| Severity | Points |
| --- | --- |
| critical | 10 |
| serious | 5 |
| moderate | 3 |
| minor | 1 |

3. **One rule can take off at most 25 points.** So 50 contrast issues can't
   push the score to 0 alone.
4. Issues with `needsReview: true` take off **0** points, because the tool
   isn't sure.
5. The score never goes below 0.

| Score | Grade |
| --- | --- |
| 90–100 | A |
| 80–89 | B |
| 70–79 | C |
| 60–69 | D |
| 0–59 | F |

**Example:** 2 critical image issues (20) + 1 serious contrast issue (5) + 1
moderate link issue (3) = 28 points off. Score 72, grade C.

**Example with the cap:** 10 critical image issues = 100 points, capped to 25.
Score 75, grade C.

## 11. Exporting to PDF and CSV

The export routes don't scan again. The client sends back the report it
already has, and the server turns it into a file.

### `export/validateReport.js`

- `validateReport(body)` checks the body is a report: an object with a
  non-empty `url`, a `rules` list and a `summary` object. `issues` must be a
  list (missing becomes `[]`) with at most **1000** items.
- `exportFilename(report, ext)` builds
  `accessibility-report-example.com-2026-11-10.csv`. The hostname is cleaned
  to `a-z 0-9 . -` only, so it can't break the HTTP header. The date is the
  scan date.

### CSV: `export/toCsv.js`

One row per issue. Columns:

`rule_id, rule_name, wcag_criterion, level, severity, needs_review, message,
selector, html_snippet, fix, help_url`

Safety and compatibility details:

- Starts with a **UTF-8 BOM** (an invisible marker) so Excel shows accents and
  non-English letters correctly.
- Every cell is wrapped in `"quotes"`, and `"` inside becomes `""`.
- Line breaks inside a cell become spaces.
- **CSV injection protection:** a cell starting with `=`, `+`, `-` or `@`
  gets a `'` in front. Otherwise Excel might run a scanned page's text as a
  formula.
- Lines end with `\r\n` (the CSV standard).

### PDF: `export/reportHtml.js` + `export/renderPdf.js`

1. `reportHtml(report)` builds a full HTML page: title, URL, date, score and
   grade, two tables (issues by severity, rules by status), one section per
   rule, and the issues of failed and review rules. Every value goes through
   `escapeHtml()`, which turns `<` into `&lt;` and so on. HTML snippets come
   from other websites, so without this a `<script>` in a snippet could run.
2. `renderPdf(html)` opens a new context in the shared Chromium with
   **JavaScript turned off**, **blocks every network request**, loads the
   HTML, and prints it as an **A4 PDF** with margins and a
   "Page X of Y" footer. The page also has a Content-Security-Policy that
   allows nothing except inline styles. The context is always closed.

## 12. Security

| Threat | Protection | Where |
| --- | --- | --- |
| **SSRF**: someone scans `http://localhost` or `http://192.168.1.1` to reach private machines through our server | Block localhost and private IP ranges, and also check what the domain resolves to with DNS | `validateUrl.js` |
| **SSRF through redirects**: a public page redirects to `127.0.0.1` or a private IP | `context.route` can't see redirects, so every browser request goes through a proxy that checks the address and blocks private ones. A main page that ends up on a private address fails with 400 | `networkGuard.js`, `browser.js`, `scanner.js` |
| **SSRF through sub-requests**: images, scripts or `fetch()` to a private address | `context.route` aborts them (cached DNS check per host), the proxy blocks any that come through a redirect. Counted in the `blocked-requests` warning | `scanner.js`, `networkGuard.js` |
| **DNS rebinding**: a domain resolves to a public IP for the check and a private IP for the browser | The proxy connects to the exact address it checked | `networkGuard.js` |
| WebRTC UDP connections that skip the proxy | Chromium flag `disable_non_proxied_udp` | `browser.js` |
| Non-web URLs like `file:///etc/passwd` or `javascript:` | Only `http:` and `https:` allowed for the scanned URL; page requests only `http`, `https`, `data`, `blob` | `validateUrl.js`, `scanner.js` |
| Too many scans or PDFs at once using up memory | At most 3 scans and 2 PDFs at once, extras wait 10 s then get 503 | `limits.js` |
| Very large pages using up memory and time | Images, fonts and media aren't downloaded; over 60,000 elements is refused; over 15,000 gets a lighter contrast check | `scanner.js` |
| Other websites calling our API from a visitor's browser | CORS allows only `CLIENT_ORIGIN` | `app.js` |
| Huge request bodies | 10 KB limit for scan, 2 MB for export, max 1000 issues | `app.js`, `validateReport.js` |
| Pages that never finish loading | 15 s scan timeout, 5 s network-idle wait | `scanner.js` |
| Scans leaking cookies to each other | New browser context per scan, always closed | `scanner.js` |
| A broken rule taking down the scan | Each rule runs in `try/catch`; crash goes to `ruleErrors` | `ruleEngine.js` |
| Scanned HTML running as code in the PDF | `escapeHtml`, JavaScript off, network blocked, strict CSP | `reportHtml.js`, `renderPdf.js` |
| Scanned text running as a formula in Excel | `'` prefix on `= + - @` | `toCsv.js` |
| Weird hostnames breaking the download header | Filename cleaned to safe characters | `validateReport.js` |
| Leaking server internals | Unknown errors return only `Internal server error` | `app.js` |
| Scanned HTML running in the React app | React escapes text by default; snippets are shown as text in `<code>` | `IssueItem.jsx` |

## 13. Frontend (client) explained file by file

### How a React app starts

1. The browser loads `client/index.html`. It has an empty
   `<div id="root"></div>` and loads `src/main.jsx`.
2. `main.jsx` imports the styles and draws `<App />` into `#root`.
   `StrictMode` runs extra checks during development.
3. From then on, React redraws parts of the page whenever **state** changes.

### Component tree

```
App
├── ScanForm                 the URL input and Scan button
├── (live region)            loading text, errors with a hint, and
│   └── ScanWarnings         notes about the scan (large page, blocked requests)
├── ReportSummary            score, grade, counts, page info
│   └── ExportButtons        Download PDF / Download CSV
└── RuleList                 the list of rules
    └── RuleItem (×6)        one expandable rule
        └── IssueItem (×n)   one issue
```

Data flows **down** through **props** (inputs to a component). Actions flow
**up** through callback functions, like `onScan`.

### `App.jsx`: the main component

State it keeps:

| State | Meaning |
| --- | --- |
| `report` | The report from the server, or `null` |
| `loading` | `true` while a scan runs |
| `error` | `null`, or `{ message, hint }` to show |
| `scanSeconds` | Shown in "this can take up to N seconds". 15 until `GET /api/health` answers with `scanTimeoutMs`, then that value in seconds. If health fails it stays 15 |

`scanPage(url)`:

1. Sets loading, clears old error and report.
2. `fetch('/api/scan', { method: 'POST', body: JSON.stringify({ url }) })`.
3. If `response.ok`: save the report. Otherwise show `data.error`, plus a
   hint picked by status code from `ERROR_HINTS`:

   | Status | Hint |
   | --- | --- |
   | 415 | Enter the address of a normal web page, not a file such as a PDF or an image. |
   | 502 | Open the URL in your normal browser to check that the page works. |
   | 503 | Too many scans are running right now. Wait a few seconds and try again. |
   | 504 | The page took too long. Try a lighter page, for example one with less content. |

   Other codes show only the server's message.
4. If `fetch` itself fails (server not running): show
   "Could not reach the server. Make sure it is running and try again."
5. Sets loading back to false.

It renders the header, the form, a live region (`aria-live="polite"`) for the
loading text, the error with its hint, and the scan warnings, and then the
report parts once a report exists. Everything that appears after a scan is
inside that live region, so screen readers announce it.

### `ScanWarnings.jsx`

Turns `report.scanWarnings` into plain sentences in a yellow box titled
"Note about this scan:" (see [Scan warnings](#scan-warnings) for the texts).
Numbers are formatted with commas (`3,000`), and one blocked request reads
"1 request to a private address was blocked". Unknown warning types are
skipped, and with no warnings nothing is shown.

### `ScanForm.jsx`

- Keeps the typed `url` and a validation `error` in state.
- On submit: trims the text, checks it starts with `http://` or `https://`.
  If not, it shows "Please enter a URL that starts with http:// or https://"
  and moves focus back to the input. Otherwise it calls `onScan(url)`.
- `noValidate` turns off the browser's own popup so the app's accessible
  message is used instead.
- The button says "Scanning..." and is disabled while loading.
- `aria-invalid` and `aria-describedby` connect the error to the input for
  screen readers.

### `ReportSummary.jsx`

- Shows page title, URL, scan time (in your local time), scan duration.
- Shows the score, the grade, a count per severity and
  "N issues in total, M need a manual check."
- Contains `ExportButtons`.
- Uses `useRef` + `useEffect` to **move focus to the "Scan report" heading**
  each time a new report appears (`tabIndex="-1"` lets a heading take focus).

### `ExportButtons.jsx`

- Two buttons: **Download PDF** and **Download CSV**.
- `download(format)` POSTs the report to `/api/export/<format>`, reads the
  file as a `blob`, reads the filename from `Content-Disposition`, and
  `saveFile()` creates a temporary `<a download>` link and clicks it.
- While working, the button says "Preparing PDF..." and clicks are ignored.
  It uses `aria-disabled` instead of `disabled` so keyboard focus stays on
  the button.
- Errors show as "Export error: ..." in a live region.

### `RuleList.jsx`

Loops over `report.rules`, and for each rule picks the issues with the same
`ruleId` and passes them to a `RuleItem`.

### `RuleItem.jsx`

- An expandable section. The header is a `<button>` inside an `<h3>` with
  `aria-expanded`, so screen readers say "expanded" or "collapsed".
- **Failed and review rules start open. Passed rules start closed.**
- Header shows name, WCAG number, level, status and issue count.
- Body shows a "Learn more about this criterion" link to the W3C page (opens
  in a new tab, with hidden text telling screen reader users that), a message
  for passed or crashed rules, and the list of issues.

### `IssueItem.jsx`

Shows one issue:

- the message
- tags: severity (colored), WCAG number, "Check manually" if `needsReview`
- **How to fix:** the fix text
- for contrast issues: color swatches for text and background, the ratio and
  the required ratio (or "unknown (background image)")
- the CSS selector and the HTML snippet

### `App.css`

All styling. Includes severity and status colors, the score box, the
expandable rule buttons, the export buttons, and a `.visually-hidden` class
that hides text on screen but keeps it for screen readers.

### `vite.config.js`

- `server.proxy`: sends `/api` requests to `http://localhost:3001` (or
  `SERVER_PORT`). This is why the client can call `/api/scan` without the
  full server address, and why CORS is not a problem in development.
- `test`: runs tests in `jsdom` (a fake browser in Node), turns on global
  `test`/`expect`/`vi`, and loads `src/tests/setup.js`.

## 14. Accessibility of the app itself

An accessibility checker should be accessible too. Things done on purpose:

| Feature | Where | Why |
| --- | --- | --- |
| `<html lang="en">` | `index.html` | Screen reader language |
| Real `<label for="url">` | `ScanForm` | Field has a name |
| `aria-invalid` + `aria-describedby` on error | `ScanForm` | Error is read with the field |
| Focus moves to the input on error | `ScanForm` | User lands where the fix is |
| `aria-live="polite"` regions | `App`, `ExportButtons` | Loading and errors are announced |
| Focus moves to "Scan report" heading | `ReportSummary` | User knows the result arrived |
| Buttons with `aria-expanded` | `RuleItem` | Open/closed state is announced |
| One `h1`, then `h2`, `h3` in order | all | Clean heading outline |
| `aria-hidden` on color swatches and +/− arrows | `IssueItem`, `RuleItem` | Decoration isn't read |
| "opens in a new tab" hidden text | `RuleItem` | No surprise new tabs |
| `aria-disabled` instead of `disabled` on export | `ExportButtons` | Keeps keyboard focus |
| Errors, hints and scan warnings inside the live region | `App`, `ScanWarnings` | Announced when they appear |
| "Learn more" links at least 24px tall | `App.css` (`.help-link a`) | WCAG 2.5.8 Target Size (found by the self-audit) |

### Self-audit (NFR3)

The checker runs on its own UI, together with axe-core, so we don't have to
guess.

```bash
cd server
npm run self-audit             # uses client/dist if it is there
npm run self-audit -- --build  # rebuilds the client first (do this after changing the client)
```

`server/comparison/self-audit.js`:

1. Builds the client with `npm run build`, or uses `client/dist` if it exists.
2. Serves `client/dist` with a tiny static server on a random local port.
3. Opens it in Playwright and sets up four states:

   | State | How |
   | --- | --- |
   | Empty form | Just open the page |
   | Form with a validation error | Type `example.com`, press Scan |
   | Finished report | `page.route` answers `/api/scan` with `client/src/tests/mockReport.js` plus two scan warnings, then every rule is expanded |
   | Error message | `page.route` answers `/api/scan` with a 502 and an error message |

4. On each state runs our six rules (`runRules` directly) and axe-core with
   the WCAG 2.x A and AA tags (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`,
   `wcag22aa`).
5. Writes `server/comparison/results/self-audit.md`: a summary table, every
   issue per state, what axe marks as "needs review", and the
   **Known exceptions** list.
6. Exits with code 1 if there is an issue that isn't a known exception.

It is a local dev script: it calls the rules directly and never goes through
the API, so `validateUrl` (which blocks `localhost`) isn't involved.

**Known exceptions** live in the `KNOWN_EXCEPTIONS` list at the top of the
script, each with a reason. There are none right now.

**Results:**

| Run | Our checker | axe-core |
| --- | --- | --- |
| First run | 0 issues in all four states | 2 × `target-size` (WCAG 2.5.8, serious) on the "Learn more" links in the report: 17px tall, needs 24px |
| After the fix | 0 | 0 in all four states, nothing to review |

Our checker found nothing because none of our six rules covers target size.
That is exactly why the audit runs axe as well.

## 15. How Playwright is used

Playwright is used in **two** places in the app and in the server **tests**.
It is not used to test the React frontend.

### In the app

| Where | What it does |
| --- | --- |
| `browser.js` | `chromium.launch({ proxy })` starts headless Chromium once, with all traffic going through the network guard |
| `scanner.js` | `browser.newContext()`, `context.route('**/*')` to check or skip each request, `context.newPage()`, `page.on('request' / 'response')` to follow redirects and the main response, `page.goto(url)` (its response gives the status and content type), `page.waitForLoadState('networkidle')`, `page.evaluate()` to count elements, `page.title()`, `context.close()` |
| rules | `page.evaluate(fn)` runs a function in the page and returns the result; `page.$eval('html', fn)` runs a function on one element; `page.evaluateHandle(fn)` keeps the result inside the page (used by color-contrast) |
| `renderPdf.js` | `newContext({ javaScriptEnabled: false })`, `page.route('**/*', r => r.abort())` blocks requests, `page.setContent(html)`, `page.pdf({ format: 'A4', ... })` |

### Key idea: two worlds

Code in a rule file runs in **Node.js** (the server). The function you pass
to `page.evaluate()` is sent into **the browser** and runs there, where
`document` and `getComputedStyle` exist. Only plain data (strings, numbers,
arrays, objects) can travel back. That is why every helper like
`selectorFor` is copied inside each in-browser function.

### In the tests

Rule tests launch their own Chromium, then use `page.setContent('<html>...')`
to load a tiny HTML string instead of a real website. This makes tests fast,
offline and predictable. Example from `image-alt.test.js`:

```js
beforeAll(async () => {
  browser = await chromium.launch();
  page = await browser.newPage();
}, 30000);

async function check(body) {
  await page.setContent(`<html lang="en"><body>${body}</body></html>`);
  const { issues, ruleErrors } = await runRules(page, [imageAlt]);
  expect(ruleErrors).toEqual([]);
  return issues;
}

it('fails an img with no alt', async () => {
  const issues = await check('<img src="a.png">');
  expect(issues[0].message).toBe('Image has no alt attribute');
});
```

The export tests call `launchBrowser()` from `browser.js` so the PDF route
has a browser to print with.

## 16. Tests

**Total: 162 tests, all passing** (144 server + 18 client).

Run them:

```bash
npm test              # everything, from the root
cd server && npm test # server only
cd client && npm test # client only
```

The server tests need Chromium installed (`npx playwright install chromium`).

### What kind of tests are there?

| Kind | What it means | Tools | Files |
| --- | --- | --- | --- |
| **Unit tests** | Test one function with plain inputs, no browser | Vitest (fake timers for `limits`) | `contrast`, `report`, `ruleEngine`, `validateUrl`, `toCsv`, `reportHtml`, `fix-suggestions`, `limits`, `networkGuard` |
| **Rule tests** | Load small HTML into real Chromium and run one rule | Vitest + Playwright | `html-lang`, `image-alt`, `form-label`, `heading-structure`, `link-text`, `color-contrast` |
| **API tests** | Send real HTTP requests to the Express app | Vitest + supertest / fetch | `app`, `export` |
| **Scan tests** | Call `scanUrl` on pages from local test servers, through the real browser and network guard. `validateUrl` is skipped (it would block `127.0.0.1`) | Vitest + Playwright + `node:http` | `scanner` |
| **UI tests** | Render React in a fake browser and click things like a user | Vitest + React Testing Library + jsdom | `App.test.jsx` |

### Server test files (`server/tests/`)

| File | What it checks |
| --- | --- |
| `contrast.test.js` | Color parsing (rgb, rgba, hex, transparent, unknown), luminance of black/white, black on white = 21, white on white = 1, #777 on white ≈ 4.48 (fails normal, passes large), blending 50% black on white, large-text thresholds, 3:1 vs 4.5:1 |
| `report.test.js` | 100/A with no issues, 10/5/3/1 points, 25-point cap per rule, never below 0, needsReview not scored, failed vs review status, crashed = error, rule fix copied to issues, rule info and counts, severity summary, sorting rules and issues, grade letters |
| `ruleEngine.test.js` | Issue-level severity, wcagCriterion and level override the rule's default; needsReview and details pass through |
| `validateUrl.test.js` | Accepts public http/https; rejects empty, malformed, other protocols, localhost, private IPs |
| `fix-suggestions.test.js` | Every rule has a `fix` and a W3C "Understanding" `helpUrl` |
| `html-lang.test.js` | Passes with lang, fails missing, fails blank |
| `image-alt.test.js` | No alt fails, `alt=""` allowed, good alt allowed, generic words/file names minor, image button, svg with/without name, aria-hidden and hidden skipped, snippet cut to 200 chars |
| `form-label.test.js` | `label[for]`, wrapping label, aria-label, aria-labelledby all pass; no label fails; placeholder flagged; missing labelledby id; hidden/submit skipped; select and textarea; option text not counted; invisible fields skipped |
| `heading-structure.test.js` | h1-h2-h3 passes, no h1, second h1 minor, skipped level, going up allowed, empty heading serious 2.4.6, `role="heading" aria-level="1"` counts, hidden h1 ignored |
| `link-text.test.js` | Good text passes, "Read more." flagged, case/space ignored, aria-label and aria-labelledby rescue vague text, empty icon link serious 4.1.2, image alt counts, aria-hidden skipped, `role="link"` checked, title used last |
| `color-contrast.test.js` | Black on white passes, #999 at 16px fails, #777 at 24px passes, semi-transparent parent background blended, background image → review, hidden text skipped, disabled and transparent skipped, cap at 50 + summary issue, `maxTextElements` stops after that many text elements |
| `app.test.js` | `GET /api/health` reports `scanTimeoutMs` (15000 by default, `SCAN_TIMEOUT_MS` when set); CORS allows the client origin and refuses others |
| `production.test.js` | With `NODE_ENV=production` and a fake `client/dist`: `/` and `/some/page` return `index.html`, built files are served, `/api/unknown` and `/api` return JSON 404, a POST to a page isn't answered with `index.html`, the API still works, a same-origin POST gets through, other origins aren't allowed, and a missing build still leaves the API working |
| `config.test.js` | Timeouts default to 15000 / 30000 / 5000 / 15000, are read from their env variables, and broken values fall back; Chromium flags with and without the sandbox |
| `browser.test.js` | After Chromium is closed from outside (like a crash), the next `getBrowser()` starts a new one that works; parallel calls share it |
| `networkGuard.test.js` | The proxy on its own, with the default rule: private IPs, `[::1]` and `localhost` are blocked, a public IP is allowed, and both `CONNECT` and plain http requests to `127.0.0.1` get 403 |
| `scanner.test.js` | Two local servers, one playing a public site and one a private machine (the guard blocks its port). Normal page: no warnings. 403 and 429 → 502 "blocked our scanner", 404 → 502 "not found", 500 → 502 "returned an error". PDF and JSON → 415. Closed port, and a redirect to a `.invalid` host → 502 "Could not connect". Redirect to the private server → 400 and it gets no request. Page with an `<img>`, a `fetch()` and a redirecting `fetch()` to the private server → scans, `blocked-requests` count 3, private server gets nothing. `image-alt` still finds a missing alt with images blocked. 20,000 elements → `large-page` warning, 61,000 → 422 |
| `limits.test.js` | With fake timers: 3 tasks run, the 4th waits; it starts when one finishes; with no free slot it gets 503 after exactly 10 s; a task that throws frees its slot |
| `export.test.js` | CSV route: content type and filename. PDF route: returns a real PDF. Validation: 400 for non-report bodies (both routes), 413 over 1000 issues, accepts bodies over 10 KB, 413 over 2 MB |
| `toCsv.test.js` | Quoting and `""`, line breaks to spaces, empty cells for null, `'` before `= + - @`, BOM + header + one row per issue, rule name and help URL filled in |
| `reportHtml.test.js` | `escapeHtml` covers `& < > " '`; a `<script>` snippet appears as text; title, summary, rules in order and footer note are there |
| `fixtures/sampleReport.js` | A fake finished report, shared by the export tests |

### Client tests (`client/src/tests/App.test.jsx`)

They replace `fetch` with a fake (`vi.fn`) that returns `mockReport.js`, so
no server is needed.

| Test | Checks |
| --- | --- |
| invalid URL | Shows the validation message and doesn't call `/api/scan` |
| health timeout | `scanTimeoutMs: 30000` from `/api/health` makes the loading text say "up to 30 seconds" |
| health default | No `scanTimeoutMs` keeps "up to 15 seconds" |
| successful scan | Shows score 72, "Grade: C", totals and rule names |
| expand/collapse | Failed rules start open, passed rules start closed |
| needs review | "Check manually" tag appears |
| backend error | The server's error message is shown |
| server down | The friendly "Could not reach the server" message |
| how to fix | Each issue shows "How to fix:" with the text |
| help links | Rules link to the W3C page, open in a new tab, with screen reader text |
| download buttons | Appear only after a scan |
| Download CSV | Posts the report to `/api/export/csv` and saves the file |
| export failure | Shows "Export error: ..." |
| 415 | Shows the server's message and the "normal web page" hint |
| 503 | Shows the server's message and the "wait a few seconds" hint |
| live region | A 504 error and its hint are inside the `aria-live` region |
| scan warnings | `large-page` and `blocked-requests` show as plain sentences ("3,000", "2 requests...") inside the live region |
| no warnings | No warning box when `scanWarnings` is empty |

### How a test reads

```js
it('takes off at most 25 points per rule', () => {
  // Arrange: make fake input
  // Act: call the function
  // Assert: expect(...).toBe(...)
});
```

`describe` groups tests. `it` / `test` is one test. `expect(x).toBe(y)`
fails the test if `x` isn't `y`. `beforeAll` / `afterAll` run once before and
after the group (used to start and close the browser).

## 17. How to add a new rule

Example: a rule that checks the page has a `<title>`.

1. Create `server/src/rules/page-title.js`:

   ```js
   export default {
     id: 'page-title',
     name: 'Page title',
     wcagCriterion: '2.4.2',
     level: 'A',
     severity: 'serious',
     description: 'The page needs a title that describes it',
     fix: 'Add a <title> inside <head> that describes the page.',
     helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/page-titled.html',

     async run(page) {
       const title = await page.title();
       if (title.trim()) return [];
       return [{ ruleId: 'page-title', message: 'Page has no title', selector: 'head', htmlSnippet: '<head>' }];
     },
   };
   ```

2. Restart the server. It loads every file in `rules/` automatically. The log
   now says `7 rule(s) loaded`.
3. Add `server/tests/page-title.test.js`, copying the pattern from
   `html-lang.test.js`.
4. Run `npm test`.

Nothing changes in the frontend: it shows whatever rules the server sends.

## 18. Project history

From `git log`, oldest first:

| Commit | What was added |
| --- | --- |
| `da20b81` Initial commit | Empty repository |
| `60dc834` Set up backend with Express, Playwright and rule engine | Server, browser, scanner, rule engine, `html-lang` rule, URL validation |
| `b1f72ff` Add image-alt rule and issue-level severity | `image-alt`; issues can now override the rule's severity |
| `61e4e6c` Add form-label, heading-structure and color-contrast rule and contrast utilities | Three rules + `utils/contrast.js` |
| `39145fc` / `666b4c2` Add a React client (PR #1) | The whole `client/` folder |
| `04f46dd` Add fix suggestions and link-text rule | `fix` and `helpUrl` on every rule and issue, `link-text` rule |
| `f051cf0` Add PDF and CSV report export | `server/src/export/`, the two export routes, `ExportButtons.jsx`, their tests |
| `4e08c08` Round 10: reliable scanning and self-audit | Network guard proxy against SSRF through redirects and sub-requests; clear errors for 403/429/404/5xx, non-HTML responses and connection failures; `scanWarnings` (`large-page`, `blocked-requests`); element limits; images, fonts and media not downloaded; at most 3 scans / 2 PDFs at once (`limits.js`); error hints and warnings in the client; `npm run self-audit` with axe-core, which found and led to fixing a target-size issue |
| *(not committed yet)* Round 11: Render deployment | Server serves `client/dist` in production with an `index.html` fallback; `PORT` from Render; timeouts from env variables (`config.js`); `scanTimeoutMs` in `/api/health` and in the loading text; low-memory Chromium flags and relaunch after a crash; root `build` and `start` scripts; [section 21](#21-deploying-to-render) |

Round 9 (the axe-core comparison in `server/comparison/`) is not in the
repository yet. So `npm run compare`, `results.md` and `results-baseline.md`
don't exist, and nothing in this round is based on them.

## 19. Known limitations

- **Automated checks only cover part of WCAG.** Many criteria (keyboard
  traps, meaningful alt text, captions) need a human. The PDF says so.
- **Only 6 rules.** Real tools like axe-core have about 100.
- **Contrast background guess.** It walks up the parent elements. If text is
  moved over another element with absolute positioning, the background can
  be wrong. Opacity is applied to the text color only.
- **Background images** can't be measured, so those become "Check manually".
- **One page per scan.** It doesn't crawl a whole site.
- **No login support.** Pages behind a login show the login page.
- **15 second limit.** Very slow pages time out. Raise `SCAN_TIMEOUT_MS` if needed.
- **Large pages are only partly checked.** Over 15,000 elements, contrast is
  checked for the first 3,000 text elements only (the report says so). Over
  60,000 elements the page is refused.
- **Pages that need their images, fonts or videos to work.** These aren't
  downloaded. The elements are still there and checked, but a page that
  builds its content after a font or image loads can look different from
  what a visitor sees. Text over a `background-image` is still marked
  "Check manually".
- **No size limit per file.** The plan was to stop any single download over
  10 MB. That isn't possible from outside the browser for `https` without
  decrypting the traffic, so it isn't done. Media is the usual large
  download, and it is blocked by type. The 15 s timeout and the element
  limit cover the rest.
- **Blocked-request count is approximate.** It counts requests the page
  started to a private address, and redirects to one. A request that
  Chromium never starts (for example because an earlier one failed) isn't
  counted.
- **Error pages from bot protection.** Some sites answer our scanner with a
  200 "checking your browser" page instead of a 403. That page gets scanned
  like any other.
- **One server only.** The scan limit counts in memory, so with two server
  processes each allows 3 scans.
- **No database.** Reports aren't saved; refresh the page and it's gone
  (download a PDF or CSV to keep it).

## 20. Common problems and fixes

| Problem | Cause | Fix |
| --- | --- | --- |
| `browserType.launch: Executable doesn't exist` | Chromium not downloaded | `cd server && npx playwright install chromium` |
| "Could not reach the server" in the app | Server not running, or on another port | Run `npm run dev` from the root; if you changed `PORT`, set `SERVER_PORT` too |
| `EADDRINUSE: address already in use :::3001` | Something else uses port 3001 | Close it, or set `PORT=3002` in `server/.env` and `SERVER_PORT=3002` for the client |
| "Local and private addresses are not allowed" | You scanned `localhost` or a LAN address | On purpose (security). Scan a public URL |
| "Scan timed out after 15s" (504) | Page or server is very slow | Try again, try a lighter page, or raise `SCAN_TIMEOUT_MS` |
| "The site blocked our scanner" (502) | The site answers 403 or 429 to automated visits | Nothing to fix on our side; try another page of the site |
| "Could not connect to the site." (502) | Site is down, or a redirect goes to a domain that doesn't exist | Open the URL in a normal browser |
| "This URL is not a web page" (415) | The URL is a PDF, an image or JSON | Scan the HTML page that links to it |
| "This page is too large to scan" (422) | Over 60,000 elements | Scan a smaller page of the site |
| "The server is busy" (503) | 3 scans were already running for 10 seconds | Wait and try again, or raise `MAX_CONCURRENT_SCANS` |
| `npm run self-audit` says "open issue(s)" | Our UI has an accessibility issue | Read `server/comparison/results/self-audit.md`, fix it, run again with `-- --build` |
| CORS error in the browser console | Client runs on a different address than `CLIENT_ORIGIN` | Update `CLIENT_ORIGIN` in `server/.env` and restart the server |
| Server won't start: `xxx.js: missing fix` | A rule file is missing a required field | Add the field named in the message |
| Render: `Executable doesn't exist at /opt/render/.cache/ms-playwright/...` | Chromium was downloaded outside the project during the build, and that folder is gone when the server starts | Set `PLAYWRIGHT_BROWSERS_PATH=0` and deploy again ("Clear build cache & deploy") |
| Render: `No usable sandbox!` or Chromium exits at startup | The Chromium sandbox can't run on Render | Set `CHROMIUM_NO_SANDBOX=true` |
| Render: `error while loading shared libraries: lib...so` | The native runtime is missing a system library Chromium needs. Render doesn't allow installing them without Docker | Deploy with a Docker image based on `mcr.microsoft.com/playwright` instead |
| Render: page shows `{"error":"Not found"}` | The client wasn't built, or the server didn't start with `--production` | Build command must be `npm run build` and start command `npm start`. The log says `(production)` on startup |
| Render: many 504s | The instance is slow | Raise `SCAN_TIMEOUT_MS` (for example `30000`) and keep `MAX_CONCURRENT_SCANS=1` |

## 21. Deploying to Render

The app runs as **one Render Web Service** on the native Node runtime, no
Docker. In production the Express server serves the built client too, so the
page and the API are on the same address and no CORS setup is needed.

### Service settings

| Setting | Value |
| --- | --- |
| Runtime | Node |
| Build Command | `npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |

Render picks the Node version from `"engines": { "node": ">=20" }` in
`package.json`.

### What the two commands do

`npm run build` (root `package.json`):

1. `npm ci --prefix server --include=dev` and the same for `client`: installs
   exactly what the lock files say. `--include=dev` is needed because Vite
   (a dev dependency) builds the client, and npm skips dev dependencies when
   `NODE_ENV=production`.
2. `npm run build --prefix client`: builds the React app into `client/dist`.
3. `cd server && npx playwright install --only-shell chromium`: downloads
   only the Chromium headless shell (smaller than full Chromium, and the
   only part a headless scan uses).

`npm start` runs `npm start --prefix server -- --production`, so the server
starts as `node src/index.js --production` and serves `client/dist`.

### Environment variables

Set them in the Render dashboard under Environment. They apply to both the
build and the running server.

| Name | Value | Why |
| --- | --- | --- |
| `PLAYWRIGHT_BROWSERS_PATH` | `0` | **Required.** Playwright then keeps Chromium inside `server/node_modules`. Without it, Chromium goes to a cache folder that isn't kept between the build and the running server |
| `CHROMIUM_NO_SANDBOX` | `true` | **Required.** Chromium's sandbox can't start on Render |
| `SCAN_TIMEOUT_MS` | `30000` | Small instances are slow. The app then says "up to 30 seconds" |
| `NAV_TIMEOUT_MS` | `25000` | Page load limit, keep it below `SCAN_TIMEOUT_MS` so a page that never loads gets a 502 ("Could not connect") instead of a 504 |
| `LOAD_WAIT_MS` | `10000` | Cap on waiting for the page's scripts after the HTML is ready |
| `NETWORK_IDLE_MS` | `5000` | Extra wait for the network to go quiet |
| `PDF_TIMEOUT_MS` | `30000` | PDF export limit |
| `MAX_CONCURRENT_SCANS` | `1` | One Chromium page at a time fits in 512 MB |
| `MAX_CONCURRENT_PDFS` | `1` | Same |

Don't set:

- `PORT`: Render sets it, and the server listens on it
- `CLIENT_ORIGIN`: only needed when the client runs on another address
- `NODE_ENV`: `npm start` already turns on production mode

### Check it worked

1. The deploy log ends with `Listening on port 10000 (production), 6 rule(s) loaded`
   (the port number is Render's).
2. `https://<your-service>.onrender.com/api/health` returns
   `{"status":"ok","scanTimeoutMs":30000}`.
3. The main page opens, and the loading text says "up to 30 seconds".

### Try it locally

```bash
npm run build   # reinstalls node_modules with npm ci, takes a few minutes
npm start       # open http://localhost:3001
```

`npm run dev` still works the same as before for development.
