import cors from 'cors';
import express from 'express';
import { HttpError } from './errors.js';
import { scanUrl } from './scanner.js';
import { assertPublicHost, validateUrl } from './validateUrl.js';

export function createApp() {
  const app = express();

  // only the frontend is allowed to call the API from a browser
  app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
  app.use(express.json({ limit: '10kb' }));

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/scan', async (req, res) => {
    const url = validateUrl(req.body?.url);
    await assertPublicHost(url);
    res.json(await scanUrl(url.href));
  });

  app.use((req, res) => {
    res.status(404).json({ error: 'Not found' });
  });

  app.use(errorHandler);
  return app;
}

function errorHandler(err, req, res, _next) {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }

  const status = err.status || 500;
  if (status >= 500 && !(err instanceof HttpError)) {
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  }

  res.status(status).json({ error: err.message });
}
