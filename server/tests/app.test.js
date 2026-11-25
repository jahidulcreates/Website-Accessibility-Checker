import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';

let server;
let baseUrl;

beforeAll(async () => {
  process.env.CLIENT_ORIGIN = 'http://localhost:5173';
  // port 0 lets the system pick a free port
  server = createApp().listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = 'http://localhost:' + server.address().port;
});

afterAll(() => {
  server.close();
});

describe('CORS', () => {
  it('allows the client origin', async () => {
    const response = await fetch(baseUrl + '/api/health', {
      headers: { Origin: 'http://localhost:5173' },
    });
    expect(response.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
  });

  it('does not allow other origins', async () => {
    const response = await fetch(baseUrl + '/api/health', {
      headers: { Origin: 'http://evil.example' },
    });
    expect(response.headers.get('access-control-allow-origin')).not.toBe('http://evil.example');
  });
});
