import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

// a fake client build, so the test doesn't need "npm run build"
const INDEX_HTML = '<!doctype html><html lang="en"><title>Checker</title><div id="root"></div></html>';

let server;
let baseUrl;
let clientDist;
const savedEnv = {};

function startApp(options) {
  const instance = createApp(options).listen(0);
  return new Promise((resolve) => instance.once('listening', () => resolve(instance)));
}

beforeAll(async () => {
  for (const name of ['NODE_ENV', 'CLIENT_ORIGIN']) savedEnv[name] = process.env[name];
  process.env.NODE_ENV = 'production';
  delete process.env.CLIENT_ORIGIN;

  clientDist = mkdtempSync(path.join(tmpdir(), 'client-dist-'));
  writeFileSync(path.join(clientDist, 'index.html'), INDEX_HTML);
  mkdirSync(path.join(clientDist, 'assets'));
  writeFileSync(path.join(clientDist, 'assets', 'app.js'), 'console.log("app")');

  server = await startApp({ clientDist });
  baseUrl = 'http://localhost:' + server.address().port;
});

afterAll(() => {
  server.close();
  rmSync(clientDist, { recursive: true, force: true });
  for (const [name, value] of Object.entries(savedEnv)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

describe('serving the client in production', () => {
  it('returns index.html for the root', async () => {
    const response = await fetch(baseUrl + '/');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/text\/html/);
    expect(await response.text()).toBe(INDEX_HTML);
  });

  it('returns index.html for any other page, like /some/page', async () => {
    const response = await fetch(baseUrl + '/some/page');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/text\/html/);
    expect(await response.text()).toBe(INDEX_HTML);
  });

  it('serves built files as they are', async () => {
    const response = await fetch(baseUrl + '/assets/app.js');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/javascript/);
    expect(await response.text()).toBe('console.log("app")');
  });

  it('returns a JSON 404 for an unknown API route', async () => {
    const response = await fetch(baseUrl + '/api/unknown');
    expect(response.status).toBe(404);
    expect(response.headers.get('content-type')).toMatch(/application\/json/);
    expect(await response.json()).toEqual({ error: 'Not found' });
  });

  it('returns a JSON 404 for /api itself', async () => {
    const response = await fetch(baseUrl + '/api');
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'Not found' });
  });

  it('does not send index.html for a POST to an unknown page', async () => {
    const response = await fetch(baseUrl + '/some/page', { method: 'POST' });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: 'Not found' });
  });

  it('keeps the API working', async () => {
    const response = await fetch(baseUrl + '/api/health');
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: 'ok' });
  });
});

describe('CORS in production', () => {
  it('lets a same-origin POST through', async () => {
    const response = await fetch(baseUrl + '/api/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: baseUrl },
      body: JSON.stringify({ url: 'not a url' }),
    });
    // reaches the route: the URL check answers, not CORS
    expect(response.status).toBe(400);
  });

  it('does not allow other origins when CLIENT_ORIGIN is not set', async () => {
    const response = await fetch(baseUrl + '/api/health', {
      headers: { Origin: 'http://evil.example' },
    });
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('production without a client build', () => {
  it('still serves the API and returns a JSON 404 for pages', async () => {
    const missing = path.join(tmpdir(), 'no-such-client-dist-' + Date.now());
    const instance = await startApp({ clientDist: missing });
    const url = 'http://localhost:' + instance.address().port;
    try {
      expect((await fetch(url + '/api/health')).status).toBe(200);
      expect((await fetch(url + '/some/page')).status).toBe(404);
    } finally {
      instance.close();
    }
  });
});
