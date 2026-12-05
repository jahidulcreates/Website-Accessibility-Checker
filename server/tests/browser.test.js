import { afterAll, beforeAll, expect, it } from 'vitest';
import { closeBrowser, getBrowser, launchBrowser } from '../src/browser.js';

beforeAll(async () => {
  await launchBrowser();
});

afterAll(async () => {
  await closeBrowser();
});

it('relaunches Chromium on the next call after it disconnects', async () => {
  const first = await getBrowser();
  // like a crash: the browser goes away without closeBrowser()
  await first.close();
  expect(first.isConnected()).toBe(false);

  const second = await getBrowser();
  expect(second).not.toBe(first);
  expect(second.isConnected()).toBe(true);

  // and it works
  const context = await second.newContext();
  await context.close();
});

it('parallel calls after a crash share one new browser', async () => {
  const first = await getBrowser();
  await first.close();

  const [a, b] = await Promise.all([getBrowser(), getBrowser()]);
  expect(a).toBe(b);
  expect(a.isConnected()).toBe(true);
});
