import { chromium } from 'playwright';

let browser;

export async function launchBrowser() {
  browser = await chromium.launch();
  return browser;
}

export function getBrowser() {
  if (!browser) throw new Error('Browser not started');
  return browser;
}

export async function closeBrowser() {
  await browser?.close();
  browser = null;
}
