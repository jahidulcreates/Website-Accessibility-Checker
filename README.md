# Website Accessibility Checker

Checks a public web page against WCAG 2.2 (Level A and AA). The backend loads the
page in headless Chromium with Playwright and runs a set of rules on it.

- `server/` – Express API
- `client/` – React frontend (not started yet)

## Setup

Requires Node.js 20+.

```bash
cd server
npm install
npx playwright install chromium
cp .env.example .env
```

## Running

```bash
npm run dev   # with auto-restart
npm start
```

Example request:

```bash
curl -X POST http://localhost:3001/api/scan \
  -H "Content-Type: application/json" \
  -d '{"url":"https://example.com"}'
```

## Tests

```bash
npm test
```

## API

`GET /api/health` returns `{ "status": "ok" }`.

`POST /api/scan` takes `{ "url": "https://..." }` and returns:

```json
{
  "url": "https://example.com/",
  "scannedAt": "2026-11-10T09:00:00.000Z",
  "durationMs": 1830,
  "pageTitle": "Example Domain",
  "issues": [],
  "ruleErrors": []
}
```

Each issue has `ruleId`, `message`, `selector`, `htmlSnippet`, `wcagCriterion`,
`level` and `severity`.

Errors come back as `{ "error": "..." }` with status 400 (bad URL),
502 (page failed to load) or 504 (scan took over 15s).

## Rules

Rules live in `server/src/rules/`, one per file, and are loaded automatically
in alphabetical order. A rule default-exports:

```js
export default {
  id: 'html-lang',
  name: 'Page language',
  wcagCriterion: '3.1.1',
  level: 'A',          // A or AA
  severity: 'serious', // critical, serious, moderate or minor
  description: '...',
  async run(page) {
    return []; // [{ ruleId, message, selector, htmlSnippet }]
  },
};
```

If a rule throws, it shows up in `ruleErrors` and the rest still run.
