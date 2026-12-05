# Website Accessibility Checker

Checks a public web page against WCAG 2.2 (Level A and AA). The backend loads the
page in headless Chromium with Playwright and runs a set of rules on it. The
frontend shows the report with a score, a grade and the issues for each rule.

- `server/` – Express API, see [server/README.md](server/README.md) for the API
- `client/` – React frontend (Vite)
- [docs/PROJECT_GUIDE.md](docs/PROJECT_GUIDE.md) – beginner's guide to the whole project

## Setup

Requires Node.js 20+.

```bash
npm install                                 # root, installs concurrently
npm run install-all                         # server and client dependencies
cd server && npx playwright install chromium && cd ..
cp server/.env.example server/.env
```

## Running

```bash
npm run dev
```

This starts the server on port 3001 and the client on http://localhost:5173.
The client sends `/api` requests to the server through the Vite proxy. If the
server runs on another port, set `SERVER_PORT` before starting the client.

## Tests

```bash
npm test             # server and client
cd client && npm test
cd server && npm test
```

## Deploying to Render

The app runs as one Render **Web Service** on the native Node runtime (no
Docker). In production the Express server also serves the built client, so
the client and the API share one address.

| Setting | Value |
| --- | --- |
| Runtime | Node |
| Build Command | `npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |

`npm run build` installs the server and client dependencies (dev ones too),
builds the client into `client/dist` and downloads the Chromium headless shell
into the server. `npm start` starts the server with `--production`, which
turns on serving `client/dist`.

Environment variables (Render dashboard → Environment):

| Name | Value | Why |
| --- | --- | --- |
| `PLAYWRIGHT_BROWSERS_PATH` | `0` | **Required.** Puts Chromium inside `server/node_modules`, so the browser downloaded during the build is still there when the server starts |
| `CHROMIUM_NO_SANDBOX` | `true` | **Required.** Chromium's sandbox can't start on Render |
| `SCAN_TIMEOUT_MS` | `30000` | Small instances are slow, give scans 30 s. The app then says "up to 30 seconds" |
| `NAV_TIMEOUT_MS` | `25000` | Page load limit, keep it below `SCAN_TIMEOUT_MS` |
| `LOAD_WAIT_MS` | `10000` | After the HTML is ready, how long to wait for the page's scripts. Shops with many tracking scripts never finish quickly, so the scan goes on after this |
| `NETWORK_IDLE_MS` | `5000` | Extra wait for the network to go quiet |
| `PDF_TIMEOUT_MS` | `30000` | PDF export limit |
| `MAX_CONCURRENT_SCANS` | `1` | One Chromium page at a time fits in 512 MB |
| `MAX_CONCURRENT_PDFS` | `1` | Same |

Don't set `PORT` (Render sets it) or `CLIENT_ORIGIN` (not needed when the
client is served from the same address).

To try the production setup locally: `npm run build`, then `npm start` and
open http://localhost:3001. `npm run build` uses `npm ci`, so it reinstalls
`node_modules` from the lock files.
