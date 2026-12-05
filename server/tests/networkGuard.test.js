import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startNetworkGuard } from '../src/networkGuard.js';

// The proxy on its own. Full scans through it are tested in scanner.test.js.

describe('network guard with the default rule', () => {
  let guard;

  beforeAll(async () => {
    guard = await startNetworkGuard();
  });

  afterAll(() => guard.close());

  it('blocks private addresses and localhost', async () => {
    expect(await guard.isAllowedUrl('http://127.0.0.1/')).toBe(false);
    expect(await guard.isAllowedUrl('http://192.168.1.1/')).toBe(false);
    expect(await guard.isAllowedUrl('http://[::1]/')).toBe(false);
    expect(await guard.isAllowedUrl('http://localhost/')).toBe(false);
  });

  it('allows public addresses', async () => {
    expect(await guard.isAllowedUrl('http://93.184.215.14/')).toBe(true);
  });

  it('refuses an https tunnel to a private address', async () => {
    const status = await new Promise((resolve, reject) => {
      const req = http.request(guard.url, { method: 'CONNECT', path: '127.0.0.1:443' });
      req.on('connect', (res, socket) => {
        socket.destroy();
        resolve(res.statusCode);
      });
      req.on('error', reject);
      req.end();
    });
    expect(status).toBe(403);
  });

  it('refuses a plain http request to a private address', async () => {
    const status = await new Promise((resolve, reject) => {
      const req = http.request(guard.url, { path: 'http://127.0.0.1:1/' }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on('error', reject);
      req.end();
    });
    expect(status).toBe(403);
  });
});
