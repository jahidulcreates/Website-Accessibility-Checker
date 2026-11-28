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
