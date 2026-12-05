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
- `MAX_CONCURRENT_SCANS`: scans that may run at once (default 3)
- `MAX_CONCURRENT_PDFS`: PDF exports that may run at once (default 2)
- `SCAN_TIMEOUT_MS`: limit for a whole scan (default 15000). `GET /api/health`
  reports it as `scanTimeoutMs`
- `NAV_TIMEOUT_MS`: limit for loading the page (default 30000)
- `LOAD_WAIT_MS`: after the HTML is ready, cap on waiting for the page's
  scripts to finish (default 10000)
- `NETWORK_IDLE_MS`: extra wait for the network to go quiet (default 5000)
- `PDF_TIMEOUT_MS`: limit for each step of a PDF export (default 15000)
- `CHROMIUM_NO_SANDBOX`: `true` starts Chromium with `--no-sandbox` (needed on
  Render, default off)

With `--production` (or `NODE_ENV=production`) the server also serves
`client/dist`. See "Deploying to Render" in the [root README](../README.md).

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
npm run self-audit             # checks our own UI with our rules and axe-core
npm run self-audit -- --build  # same, but rebuilds the client first
```

The self-audit writes `comparison/results/self-audit.md`.

## API

`GET /api/health` returns `{ "status": "ok", "scanTimeoutMs": 15000 }`.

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
      "fix": "Make the text color darker or the background lighter (or the other way around) until the contrast reaches the required ratio.",
      "helpUrl": "https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html",
      "status": "failed",
      "issueCount": 1
    },
    {
      "id": "html-lang",
      "name": "Page language",
      "wcagCriterion": "3.1.1",
      "level": "A",
      "severity": "serious",
      "fix": "Add a lang attribute to the <html> element with the main language of the page, for example lang=\"en\".",
      "helpUrl": "https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html",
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
      "fix": "Darken the text or lighten the background until the contrast is at least 4.5:1.",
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
  "ruleErrors": [],
  "scanWarnings": []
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
| `scanWarnings` | Notes about the scan, always a list (empty when all went normally), see below |

### Rules

Each rule has `id`, `name`, `wcagCriterion`, `level` (A or AA), `severity`,
`fix`, `helpUrl`, `issueCount` and a `status`:

- `passed`: no issues
- `failed`: at least one issue
- `review`: only issues that need a manual check
- `error`: the rule crashed (it is also listed in `ruleErrors`)

`fix` is general advice on how to fix the rule's problems. `helpUrl` links to
the W3C "Understanding" page for the rule's WCAG criterion.

Current rules:

| id | WCAG | Level | Checks |
| --- | --- | --- | --- |
| `color-contrast` | 1.4.3 | AA | Text contrast against its background |
| `form-label` | 4.1.2 | A | Form fields have a label |
| `heading-structure` | 1.3.1 | A | One h1, no skipped heading levels, no empty headings |
| `html-lang` | 3.1.1 | A | `<html>` has a `lang` attribute |
| `image-alt` | 1.1.1 | A | Images have alt text |
| `link-text` | 2.4.4 | A | Links have text that says where they go |

### Issues

Each issue has `ruleId`, `message`, `selector`, `htmlSnippet`, `wcagCriterion`,
`level`, `severity` (critical, serious, moderate or minor) and `fix`. An issue
can use a different severity, criterion, level or fix than its rule. `fix` is
the rule's fix unless the issue needs different advice, for example a field
that only has a placeholder, an empty heading, text over a background image,
or a link with no text at all. color-contrast puts the required ratio in its
fix.

Optional fields:

- `needsReview: true`: the tool can't decide, a person has to check it
- `details`: extra data. color-contrast puts `foreground`, `background`,
  `ratio`, `required`, `fontSize`, `fontWeight` and `isLargeText` here.
  For text over a background image, `background` and `ratio` are `null`.

### Scan warnings

The report is valid but less complete than usual:

- `{ "type": "large-page", "elementCount": 26874, "textElementLimit": 3000 }`:
  the page has over 15,000 elements, so color-contrast only checked the
  first 3,000 text elements.
- `{ "type": "blocked-requests", "count": 2 }`: the page tried to load
  something from a private, loopback or link-local address (directly or
  through a redirect), or used a protocol other than http, https, data or
  blob. Those requests were blocked.

Images, fonts and media are never downloaded during a scan (the elements
stay in the page). Those aren't counted as blocked requests.

### Score

The score starts at 100. Each issue takes off points by its severity:
critical 10, serious 5, moderate 3, minor 1. One rule can take off at most
25 points, so one rule with many issues can't push the score to 0 on its
own. Issues with `needsReview` don't count. The score never goes below 0.

### Errors

Errors come back as `{ "error": "..." }` with status:

- 400: missing or invalid URL, a private address, a domain that doesn't
  resolve, invalid JSON, or "The page redirected to a private address, which
  is not allowed."
- 413: the request body is over 10 KB
- 415: "This URL is not a web page (<content type>). Only HTML pages can be
  scanned." (PDF, image, JSON...)
- 422: "This page is too large to scan (over 60,000 elements)."
- 502: the site answered with an error or couldn't be reached:
  - 403/429: "The site blocked our scanner (HTTP 403). Some sites don't allow automated visits."
  - 404: "The page was not found (HTTP 404). Check the URL."
  - other 4xx/5xx: "The site returned an error (HTTP <code>)."
  - no response: "Could not connect to the site."
- 503: "The server is busy, try again in a moment." (more than
  `MAX_CONCURRENT_SCANS` scans, default 3, and no slot freed up in 10 s)
- 504: the scan took over 15 seconds
- 500: something else went wrong on the server

### Export

The export endpoints turn a finished report into a file. They take the report
object exactly as `/api/scan` returned it, so nothing is scanned again.

```bash
curl -X POST http://localhost:3001/api/export/csv   -H "Content-Type: application/json"   --data @report.json -o report.csv
```

`POST /api/export/csv` returns one row per issue:

- `Content-Type: text/csv; charset=utf-8`
- `Content-Disposition: attachment; filename="accessibility-report-<hostname>-<YYYY-MM-DD>.csv"`

Columns, in this order:

| Column | From |
| --- | --- |
| `rule_id` | `issue.ruleId` |
| `rule_name` | the rule's `name` |
| `wcag_criterion` | `issue.wcagCriterion` |
| `level` | `issue.level` |
| `severity` | `issue.severity` |
| `needs_review` | `yes` or `no` |
| `message` | `issue.message` |
| `selector` | `issue.selector` |
| `html_snippet` | `issue.htmlSnippet` |
| `fix` | `issue.fix` |
| `help_url` | the rule's `helpUrl` |

The file starts with a UTF-8 BOM so Excel shows non-English characters
correctly. Every field is quoted, line breaks inside a field become spaces,
and a cell that starts with `=`, `+`, `-` or `@` gets a `'` in front so
spreadsheets don't run it as a formula.

`POST /api/export/pdf` returns an A4 PDF with the score, issue counts, one
section per rule (in report order) and the issues of failed and review rules:

- `Content-Type: application/pdf`
- `Content-Disposition: attachment; filename="accessibility-report-<hostname>-<YYYY-MM-DD>.pdf"`

The PDF is printed by the shared Playwright browser. Snippets come from other
sites, so every value is HTML-escaped, JavaScript is turned off and all
network requests from the PDF page are blocked.

The date in the filename is the scan date (`scannedAt`).

Export errors come back as `{ "error": "..." }` with status:

- 400: invalid JSON, or the body is not a report (missing `url`, `rules` or
  `summary`, or `issues` is not an array)
- 413: the body is over 2 MB, or the report has more than 1000 issues
- 503: PDF only, more than `MAX_CONCURRENT_PDFS` (default 2) and no slot
  freed up in 10 s
- 500: the PDF could not be created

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
  fix: 'Add a lang attribute to the <html> element, for example lang="en".',
  helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html',
  async run(page) {
    // [{ ruleId, message, selector, htmlSnippet }], optional severity,
    // wcagCriterion, level, fix, needsReview and details
    return [];
  },
};
```

All fields except `run` are required, and `fix` and `helpUrl` can't be empty,
or the server won't start. If a rule throws, it shows up in `ruleErrors` and
the rest still run.
