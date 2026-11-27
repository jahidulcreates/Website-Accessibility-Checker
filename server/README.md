# Server

Express API that loads a page in headless Chromium with Playwright and runs
the accessibility rules on it.

## Setup

Requires Node.js 20+.

```bash
cd server
npm install
npx playwright install chromium
cp .env.example .env
```

`.env` settings:

- `PORT`: the server port (default 3001)
- `CLIENT_ORIGIN`: the frontend address, the only origin allowed to call the
  API from a browser (default http://localhost:5173)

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

`POST /api/scan` takes `{ "url": "https://..." }` and returns a report:

```json
{
  "url": "https://example.com/",
  "scannedAt": "2026-11-10T09:00:00.000Z",
  "durationMs": 1830,
  "pageTitle": "Example Domain",
  "score": 95,
  "grade": "A",
  "summary": {
    "total": 1,
    "critical": 0,
    "serious": 1,
    "moderate": 0,
    "minor": 0,
    "needsReview": 0
  },
  "rules": [
    {
      "id": "color-contrast",
      "name": "Color contrast",
      "wcagCriterion": "1.4.3",
      "level": "AA",
      "severity": "serious",
      "status": "failed",
      "issueCount": 1
    },
    {
      "id": "html-lang",
      "name": "Page language",
      "wcagCriterion": "3.1.1",
      "level": "A",
      "severity": "serious",
      "status": "passed",
      "issueCount": 0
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
      "details": {
        "foreground": "#999999",
        "background": "#ffffff",
        "ratio": 2.85,
        "required": 4.5,
        "fontSize": 16,
        "fontWeight": 400,
        "isLargeText": false
      }
    }
  ],
  "ruleErrors": []
}
```

### Report fields

| Field | Meaning |
| --- | --- |
| `url` | The URL that was scanned |
| `scannedAt` | When the scan started (ISO date) |
| `durationMs` | How long the scan took |
| `pageTitle` | The page's `<title>` |
| `score` | 0 to 100, see below |
| `grade` | A (90+), B (80+), C (70+), D (60+) or F |
| `summary` | Issue counts: `total`, one per severity, and `needsReview` |
| `rules` | One entry for every rule that was run, sorted failed, review, error, passed |
| `issues` | Every problem found, sorted critical, serious, moderate, minor |
| `ruleErrors` | Rules that crashed: `{ ruleId, message }` |

### Rules

Each rule has `id`, `name`, `wcagCriterion`, `level` (A or AA), `severity`,
`issueCount` and a `status`:

- `passed`: no issues
- `failed`: at least one issue
- `review`: only issues that need a manual check
- `error`: the rule crashed (it is also listed in `ruleErrors`)

### Issues

Each issue has `ruleId`, `message`, `selector`, `htmlSnippet`, `wcagCriterion`,
`level` and `severity` (critical, serious, moderate or minor). An issue can
use a different severity, criterion or level than its rule.

Optional fields:

- `needsReview: true`: the tool can't decide, a person has to check it
- `details`: extra data. color-contrast puts `foreground`, `background`,
  `ratio`, `required`, `fontSize`, `fontWeight` and `isLargeText` here.
  For text over a background image, `background` and `ratio` are `null`.

### Score

The score starts at 100. Each issue takes off points by its severity:
critical 10, serious 5, moderate 3, minor 1. One rule can take off at most
25 points, so one rule with many issues can't push the score to 0 on its
own. Issues with `needsReview` don't count. The score never goes below 0.

### Errors

Errors come back as `{ "error": "..." }` with status:

- 400: missing or invalid URL, or invalid JSON
- 502: the page failed to load
- 504: the scan took over 15 seconds
- 500: something else went wrong on the server

## Adding a rule

Rules live in `src/rules/`, one per file, and are loaded automatically in
alphabetical order. A rule default-exports:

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
