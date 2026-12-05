import cors from 'cors';
import express from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getTimeouts, isProduction } from './config.js';
import { HttpError } from './errors.js';
import { renderPdf } from './export/renderPdf.js';
import { reportHtml } from './export/reportHtml.js';
import { reportToCsv } from './export/toCsv.js';
import { exportFilename, validateReport } from './export/validateReport.js';
import { getPdfLimiter, getScanLimiter } from './limits.js';
import { scanUrl } from './scanner.js';
import { assertPublicHost, validateUrl } from './validateUrl.js';

// the built React app (npm run build in client/)
const DEFAULT_CLIENT_DIST = fileURLToPath(new URL('../../client/dist', import.meta.url));

// Options are only for tests: clientDist replaces the client/dist folder.
export function createApp({ clientDist = DEFAULT_CLIENT_DIST } = {}) {
  const app = express();
  const production = isProduction();

  // Only the frontend may call the API from another origin.
  // Content-Disposition is exposed so the browser can read the download filename.
  // In production the client is served by this app (same origin), and the
  // browser doesn't apply CORS to same-origin requests, so no other origin is
  // allowed unless CLIENT_ORIGIN is set.
  app.use(
    cors({
      origin: process.env.CLIENT_ORIGIN || (production ? false : 'http://localhost:5173'),
      exposedHeaders: ['Content-Disposition'],
    }),
  );

  // Export routes get the whole report in the body, so they get a bigger limit.
  // The second parser skips requests the first one already parsed.
  app.use('/api/export', express.json({ limit: '2mb' }));
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (req, res) => {
    // the client reads scanTimeoutMs to tell the user how long a scan can take
    res.json({ status: 'ok', scanTimeoutMs: getTimeouts().scanMs });
  });

  app.post('/api/scan', async (req, res) => {
    const url = validateUrl(req.body?.url);
    await assertPublicHost(url);
    // at most MAX_CONCURRENT_SCANS at once, extra ones wait or get a 503
    res.json(await getScanLimiter().run(() => scanUrl(url.href)));
  });

  app.post('/api/export/csv', (req, res) => {
    const report = validateReport(req.body);
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${exportFilename(report, 'csv')}"`,
    });
    res.send(reportToCsv(report));
  });

  app.post('/api/export/pdf', async (req, res) => {
    const report = validateReport(req.body);
    const pdf = await getPdfLimiter().run(() => renderPdf(reportHtml(report)));
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${exportFilename(report, 'pdf')}"`,
    });
    res.send(pdf);
  });

  if (production) serveClient(app, clientDist);

  app.use((req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use(errorHandler);
  return app;
}

function isApiPath(urlPath) {
  return urlPath === '/api' || urlPath.startsWith('/api/');
}

// Serves the built client. Any other GET that isn't an API route gets
// index.html, so reloading the page on any path still opens the app.
function serveClient(app, clientDist) {
  const indexHtml = path.join(clientDist, 'index.html');
  if (!existsSync(indexHtml)) {
    console.warn(`No client build at ${clientDist}, run "npm run build" in the project root`);
    return;
  }

  const files = express.static(clientDist, { index: false });
  app.use((req, res, next) => (isApiPath(req.path) ? next() : files(req, res, next)));

  app.use((req, res, next) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || isApiPath(req.path)) return next();
    res.sendFile(indexHtml);
  });
}

function errorHandler(err, req, res, _next) {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }

  if (err.type === 'entity.too.large') {
    const limit = req.path.startsWith('/api/export') ? '2 MB' : '10 KB';
    return res.status(413).json({ error: 'Request body is too large, the limit is ' + limit });
  }

  const status = err.status || 500;
  if (status >= 500 && !(err instanceof HttpError)) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }

  res.status(status).json({ error: err.message });
}
