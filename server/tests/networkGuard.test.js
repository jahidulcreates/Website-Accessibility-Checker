import http from 'node:http';
import net from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connectToAny, orderAddresses, startNetworkGuard } from '../src/networkGuard.js';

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

describe('connecting to a host with several addresses', () => {
  it('puts IPv4 addresses before IPv6 ones', () => {
    expect(orderAddresses(['2606:4700::1', '93.184.215.14', '::2', '1.1.1.1'])).toEqual([
      '93.184.215.14',
      '1.1.1.1',
      '2606:4700::1',
      '::2',
    ]);
  });

  it('falls back to the next address when the first one fails', async () => {
    // listens on IPv4 only, so ::1 is refused (or unreachable) and 127.0.0.1 answers
    const server = net.createServer((socket) => socket.end('hi'));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    try {
      const socket = await connectToAny(['::1', '127.0.0.1'], port, 2000);
      expect(socket.remoteAddress).toBe('127.0.0.1');
      socket.destroy();
    } finally {
      server.close();
    }
  });

  it('fails when no address answers', async () => {
    const server = net.createServer();
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    await new Promise((resolve) => server.close(resolve));

    await expect(connectToAny(['127.0.0.1'], port, 2000)).rejects.toThrow();
  });
});
