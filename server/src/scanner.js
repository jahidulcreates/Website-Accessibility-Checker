import { getBrowser } from './browser.js';
import { HttpError } from './errors.js';
import { buildReport } from './report.js';
import { getRules, runRules } from './ruleEngine.js';

const SCAN_TIMEOUT = 15000;
const IDLE_TIMEOUT = 5000;

export async function scanUrl(url) {
  const start = Date.now();
  const rules = await getRules();
  const context = await getBrowser().newContext();

  try {
    const result = await withTimeout(inspectPage(context, url, rules), SCAN_TIMEOUT);
    return {
      url,
      scannedAt: new Date(start).toISOString(),
      durationMs: Date.now() - start,
      ...result,
    };
  } finally {
    // also aborts whatever is still running if we timed out
    await context.close();
  }
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new HttpError(504, `Scan timed out after ${ms / 1000}s`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function inspectPage(context, url, rules) {
  const page = await context.newPage();

  try {
    await page.goto(url, { waitUntil: 'load' });
  } catch (err) {
    throw new HttpError(502, `Failed to load page: ${err.message.split('\n')[0]}`);
  }

  // some pages poll forever and never go idle, so this is best effort
  await page.waitForLoadState('networkidle', { timeout: IDLE_TIMEOUT }).catch(() => {});

  const pageTitle = await page.title();
  const { issues, ruleErrors } = await runRules(page, rules);
  const report = buildReport(rules, issues, ruleErrors);
  return { pageTitle, ...report, ruleErrors };
}
