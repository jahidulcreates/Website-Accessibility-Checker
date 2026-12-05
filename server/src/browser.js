import { chromium } from 'playwright';
import { chromiumNoSandbox } from './config.js';
import { startNetworkGuard } from './networkGuard.js';

let browser;
let guard;
// the relaunch in progress, so parallel scans share one new browser
let relaunching = null;

// Flags that keep Chromium small on a server with little memory.
export function chromiumArgs(noSandbox = chromiumNoSandbox()) {
  const args = [
    // WebRTC can open UDP connections that skip the proxy
    '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
    // /dev/shm is tiny in many containers, use /tmp instead
    '--disable-dev-shm-usage',
    '--disable-gpu',
  ];
  // No --no-zygote: without the zygote every page process starts from
  // scratch, which costs extra CPU. With it, scans timed out on Render's free plan.
  if (noSandbox) args.push('--no-sandbox');
  return args;
}

async function startChromium() {
  const noSandbox = chromiumNoSandbox();
  const instance = await chromium.launch({
    proxy: { server: guard.url },
    // Playwright adds --no-sandbox by default, this keeps it under our control
    chromiumSandbox: !noSandbox,
    args: chromiumArgs(noSandbox),
  });
  instance.on('disconnected', () => {
    // closeBrowser() clears `browser` first, so this only runs on a crash
    if (browser === instance) {
      browser = null;
      console.warn('Chromium disconnected, it will be relaunched on the next scan');
    }
  });
  return instance;
}

// Every request the browser makes goes through the network guard, which
// blocks local and private addresses (see networkGuard.js).
// Options are only for tests: isAllowed(ip, port) replaces the address check.
export async function launchBrowser(options = {}) {
  guard = await startNetworkGuard(options);
  browser = await startChromium();
  return browser;
}

// Returns the shared browser. If it crashed or was killed (for example when
// the server ran out of memory), a new one is started first.
export async function getBrowser() {
  if (browser?.isConnected()) return browser;
  if (!guard) throw new Error('Browser not started');

  relaunching ??= startChromium()
    .then((instance) => {
      browser = instance;
      return instance;
    })
    .finally(() => {
      relaunching = null;
    });
  return relaunching;
}

export function getNetworkGuard() {
  if (!guard) throw new Error('Browser not started');
  return guard;
}

export async function closeBrowser() {
  const pending = relaunching;
  const instance = browser;
  const proxy = guard;
  browser = null;
  guard = null;
  // a relaunch that was still starting would set `browser` when it finishes
  const relaunched = await pending?.catch(() => null);
  browser = null;
  await relaunched?.close();
  await instance?.close();
  await proxy?.close();
}
