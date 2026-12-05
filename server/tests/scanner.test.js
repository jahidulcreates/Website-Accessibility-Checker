import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeBrowser, launchBrowser } from '../src/browser.js';
import { loadErrorReason, scanUrl } from '../src/scanner.js';

// "Could not connect to the site." with an optional Chromium code before the dot
const CONNECT_ERROR = expect.stringMatching(/^Could not connect to the site( \(net::ERR_[A-Z_]+\))?\.$/);

// The scanner is called directly, so validateUrl is skipped (test only).
// Two local servers: "site" plays a public website, "secret" plays a private
// machine. The network guard is told to block the secret server's port,
// because in a test both of them run on 127.0.0.1.

function startServer(handler) {
  const server = http.createServer(handler);
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

function baseUrl(server) {
  return `http://127.0.0.1:${server.address().port}`;
}

function page(body) {
  return `<html lang="en"><head><title>Test page</title></head><body><h1>Test</h1>${body}</body></html>`;
}

let site;
let secret;
let secretHits = [];

beforeAll(async () => {
  secret = await startServer((req, res) => {
    secretHits.push(req.url);
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<html><body>secret</body></html>');
  });
  const secretUrl = baseUrl(secret);

  const routes = {
    '/ok': () => [200, 'text/html', page('<p>Hello</p>')],
    '/403': () => [403, 'text/html', page('Forbidden')],
    '/429': () => [429, 'text/html', page('Slow down')],
    '/404': () => [404, 'text/html', page('Not found')],
    '/500': () => [500, 'text/html', page('Broken')],
    '/pdf': () => [200, 'application/pdf', '%PDF-1.4\n%%EOF'],
    '/json': () => [200, 'application/json', '{"a":1}'],
    '/private-subrequests': () => [
      200,
      'text/html',
      page(`<img src="${secretUrl}/pixel.png" alt="Pixel">
        <script>fetch('${secretUrl}/data').catch(() => {}); fetch('/hop').catch(() => {});</script>`),
    ],
    '/missing-alt': () => [200, 'text/html', page('<img src="/photo.png">')],
    '/large': () => [200, 'text/html', page('<div></div>'.repeat(20000))],
    '/huge': () => [200, 'text/html', page('<div></div>'.repeat(61000))],
    // like a shop page with a tracking script that takes forever
    '/slow-script': () => [200, 'text/html', page('<p>Hello</p><script async src="/never.js"></script>')],
  };

  site = await startServer((req, res) => {
    if (req.url === '/redirect') {
      res.writeHead(302, { Location: secretUrl + '/admin' });
      return res.end();
    }
    if (req.url === '/redirect-nowhere') {
      // .invalid never resolves (RFC 2606)
      res.writeHead(302, { Location: 'http://no-such-host.invalid/' });
      return res.end();
    }
    // never answers, so the page's load event never fires
    if (req.url === '/never.js') return;
    if (req.url === '/hop') {
      res.writeHead(302, { Location: secretUrl + '/from-redirect' });
      return res.end();
    }
    const route = routes[req.url];
    if (!route) {
      res.writeHead(200, { 'Content-Type': 'image/png' });
      return res.end();
    }
    const [status, type, body] = route();
    res.writeHead(status, { 'Content-Type': type });
    res.end(body);
  });

  const secretPort = secret.address().port;
  await launchBrowser({ isAllowed: (ip, port) => port !== secretPort });
}, 30000);

afterAll(async () => {
  await closeBrowser();
  site?.closeAllConnections();
  site?.close();
  secret?.close();
});

const scan = (path) => scanUrl(baseUrl(site) + path);

describe('slow pages', () => {
  it('scans a page whose load event never fires, after a capped wait', async () => {
    const saved = { ...process.env };
    Object.assign(process.env, { SCAN_TIMEOUT_MS: '15000', LOAD_WAIT_MS: '1000', NETWORK_IDLE_MS: '500' });
    try {
      const report = await scan('/slow-script');
      expect(report.pageTitle).toBe('Test page');
      // the 1 s load wait and 0.5 s idle wait, not the 15 s scan timeout
      expect(report.durationMs).toBeLessThan(8000);
    } finally {
      for (const name of ['SCAN_TIMEOUT_MS', 'LOAD_WAIT_MS', 'NETWORK_IDLE_MS']) {
        if (saved[name] === undefined) delete process.env[name];
        else process.env[name] = saved[name];
      }
    }
  }, 30000);
});

describe('page loading errors', () => {
  it('scans a normal page and has no warnings', async () => {
    const report = await scan('/ok');
    expect(report.pageTitle).toBe('Test page');
    expect(report.scanWarnings).toEqual([]);
  }, 30000);

  it.each([
    ['/403', "The site blocked our scanner (HTTP 403). Some sites don't allow automated visits."],
    ['/429', "The site blocked our scanner (HTTP 429). Some sites don't allow automated visits."],
    ['/404', 'The page was not found (HTTP 404). Check the URL.'],
    ['/500', 'The site returned an error (HTTP 500).'],
  ])('%s gives a 502 with a clear message', async (path, message) => {
    await expect(scan(path)).rejects.toMatchObject({ status: 502, message });
  }, 30000);

  it('a PDF gives a 415', async () => {
    await expect(scan('/pdf')).rejects.toMatchObject({
      status: 415,
      message: 'This URL is not a web page (application/pdf). Only HTML pages can be scanned.',
    });
  }, 30000);

  it('JSON gives a 415', async () => {
    await expect(scan('/json')).rejects.toMatchObject({ status: 415 });
  }, 30000);

  it('a closed port gives "Could not connect to the site" with the Chromium error code', async () => {
    const closed = await startServer(() => {});
    const url = baseUrl(closed) + '/';
    await new Promise((resolve) => closed.close(resolve));
    await expect(scanUrl(url)).rejects.toMatchObject({ status: 502, message: CONNECT_ERROR });
  }, 30000);

  it('a redirect to a host that does not exist is a connection error, not a private address', async () => {
    await expect(scan('/redirect-nowhere')).rejects.toMatchObject({ status: 502, message: CONNECT_ERROR });
  }, 30000);

  it('loadErrorReason keeps only the error code, a timeout or a crash', () => {
    expect(loadErrorReason(new Error('page.goto: net::ERR_TUNNEL_CONNECTION_FAILED at https://a.com/\nCall log: ...'))).toBe(
      'net::ERR_TUNNEL_CONNECTION_FAILED',
    );
    expect(loadErrorReason(new Error('page.goto: Timeout 25000ms exceeded.'))).toBe('page load timed out');
    expect(loadErrorReason(new Error('page.goto: Page crashed'))).toBe('browser page crashed');
    expect(loadErrorReason(new Error('something else at https://secret.example'))).toBeNull();
  });
});

describe('private addresses (SSRF)', () => {
  it('a redirect to a private address is blocked with 400', async () => {
    secretHits = [];
    await expect(scan('/redirect')).rejects.toMatchObject({
      status: 400,
      message: 'The page redirected to a private address, which is not allowed.',
    });
    expect(secretHits).toEqual([]);
  }, 30000);

  it('a page with sub-requests to a private address still scans and reports them', async () => {
    secretHits = [];
    const report = await scan('/private-subrequests');
    expect(report.pageTitle).toBe('Test page');
    // the image, the direct fetch and the fetch that redirects
    expect(report.scanWarnings).toEqual([{ type: 'blocked-requests', count: 3 }]);
    expect(secretHits).toEqual([]);
  }, 30000);
});

describe('heavy pages', () => {
  it('image-alt still finds a missing alt when images are blocked', async () => {
    const report = await scan('/missing-alt');
    const altIssues = report.issues.filter((issue) => issue.ruleId === 'image-alt');
    expect(altIssues).toHaveLength(1);
    expect(altIssues[0].message).toBe('Image has no alt attribute');
  }, 30000);

  it('a page with 20,000 elements scans with a large-page warning', async () => {
    const report = await scan('/large');
    expect(report.scanWarnings).toEqual([
      { type: 'large-page', elementCount: expect.any(Number), textElementLimit: 3000 },
    ]);
    expect(report.scanWarnings[0].elementCount).toBeGreaterThan(20000);
  }, 30000);

  it('a page with 61,000 elements gives a 422', async () => {
    await expect(scan('/huge')).rejects.toMatchObject({
      status: 422,
      message: 'This page is too large to scan (over 60,000 elements).',
    });
  }, 30000);
});
