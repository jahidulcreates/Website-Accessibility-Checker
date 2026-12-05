import { chromium } from 'playwright';
import { startNetworkGuard } from './networkGuard.js';

let browser;
let guard;

// Every request the browser makes goes through the network guard, which
// blocks local and private addresses (see networkGuard.js).
// Options are only for tests: isAllowed(ip, port) replaces the address check.
export async function launchBrowser(options = {}) {
  guard = await startNetworkGuard(options);
  browser = await chromium.launch({
    proxy: { server: guard.url },
    // WebRTC can open UDP connections that skip the proxy
    args: ['--force-webrtc-ip-handling-policy=disable_non_proxied_udp'],
  });
  return browser;
}

export function getBrowser() {
  if (!browser) throw new Error('Browser not started');
  return browser;
}

export function getNetworkGuard() {
  if (!guard) throw new Error('Browser not started');
  return guard;
}

export async function closeBrowser() {
  await browser?.close();
  await guard?.close();
  browser = null;
  guard = null;
}
