import { getBrowser, getNetworkGuard } from './browser.js';
import { getTimeouts } from './config.js';
import { HttpError } from './errors.js';
import { buildReport } from './report.js';
import { getRules, runRules } from './ruleEngine.js';

// heavy pages: over LARGE_PAGE we still scan but check less contrast,
// over MAX_PAGE we refuse
export const LARGE_PAGE_ELEMENTS = 15000;
export const MAX_PAGE_ELEMENTS = 60000;
export const LARGE_PAGE_TEXT_LIMIT = 3000;

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'data:', 'blob:']);
// Not needed by any rule. Blocking images doesn't remove the <img> elements,
// so image-alt still works, the files just aren't downloaded.
const BLOCKED_RESOURCE_TYPES = new Set(['image', 'media', 'font']);
const HTML_TYPES = new Set(['text/html', 'application/xhtml+xml']);

export async function scanUrl(url) {
  const start = Date.now();
  const rules = await getRules();
  const timeouts = getTimeouts();
  const browser = await getBrowser();
  const context = await browser.newContext();

  try {
    const result = await withTimeout(inspectPage(context, url, rules, timeouts), timeouts.scanMs);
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

async function inspectPage(context, url, rules, timeouts) {
  const page = await context.newPage();
  const network = await guardRequests(context, page);

  let response = null;
  let loadError = null;
  try {
    // only until the HTML is parsed: waiting for 'load' means waiting for every
    // third-party script (analytics, chat, reviews), which can take over 30 s
    response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: timeouts.navMs });
  } catch (err) {
    loadError = err;
  }

  // checked first, so a blocked redirect isn't reported as a network error
  if (await network.mainPageWasBlocked()) {
    throw new HttpError(400, 'The page redirected to a private address, which is not allowed.');
  }

  // goto throws for downloads (like a PDF) but the response event still fired
  response ??= network.lastMainResponse();
  if (response) checkResponse(response);
  if (loadError) {
    // the full reason goes to the server log, a short code to the user
    console.warn(`Could not load ${url}: ${loadError.message.split('\n')[0]}`);
    const reason = loadErrorReason(loadError);
    throw new HttpError(502, reason ? `Could not connect to the site (${reason}).` : 'Could not connect to the site.');
  }

  // Best effort, both capped: give scripts that build the page time to run,
  // then a moment for the network to go quiet. Some pages never finish either.
  await page.waitForLoadState('load', { timeout: timeouts.loadWaitMs }).catch(() => {});
  await page.waitForLoadState('networkidle', { timeout: timeouts.networkIdleMs }).catch(() => {});

  const scanWarnings = [];
  const ruleOptions = {};

  const elementCount = await page.evaluate(() => document.getElementsByTagName('*').length);
  if (elementCount > MAX_PAGE_ELEMENTS) {
    throw new HttpError(422, 'This page is too large to scan (over 60,000 elements).');
  }
  if (elementCount > LARGE_PAGE_ELEMENTS) {
    ruleOptions.maxTextElements = LARGE_PAGE_TEXT_LIMIT;
    scanWarnings.push({ type: 'large-page', elementCount, textElementLimit: LARGE_PAGE_TEXT_LIMIT });
  }

  const pageTitle = await page.title();
  const { issues, ruleErrors } = await runRules(page, rules, ruleOptions);
  const report = buildReport(rules, issues, ruleErrors);

  const blockedCount = await network.blockedCount();
  if (blockedCount > 0) {
    scanWarnings.push({ type: 'blocked-requests', count: blockedCount });
  }

  return { pageTitle, ...report, ruleErrors, scanWarnings };
}

// A short, safe reason from Playwright's error: the Chromium error code,
// a timeout or a crash. Nothing else from the message is shown to the user.
export function loadErrorReason(err) {
  const message = err?.message || '';
  const code = message.match(/net::ERR_[A-Z0-9_]+/);
  if (code) return code[0];
  if (/Timeout \d+ms exceeded/.test(message)) return 'page load timed out';
  if (/crash/i.test(message)) return 'browser page crashed';
  if (/closed/i.test(message)) return 'browser closed';
  return null;
}

// Turns a bad main response into a clear error.
function checkResponse(response) {
  const status = response.status();
  if (status === 403 || status === 429) {
    throw new HttpError(502, `The site blocked our scanner (HTTP ${status}). Some sites don't allow automated visits.`);
  }
  if (status === 404) {
    throw new HttpError(502, 'The page was not found (HTTP 404). Check the URL.');
  }
  if (status >= 400) {
    throw new HttpError(502, `The site returned an error (HTTP ${status}).`);
  }

  // no content type: the browser guesses, and it loaded fine, so allow it
  const type = (response.headers()['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (type && !HTML_TYPES.has(type)) {
    throw new HttpError(415, `This URL is not a web page (${type}). Only HTML pages can be scanned.`);
  }
}

function isMainFrameNavigation(request, page) {
  try {
    return request.isNavigationRequest() && request.frame() === page.mainFrame();
  } catch {
    // requests from service workers have no frame
    return false;
  }
}

// Checks every request of the scan.
// context.route sees each request once, but not the redirects that follow it.
// Those are stopped by the network guard (the proxy in networkGuard.js);
// here we only count them and spot a main page that was redirected.
async function guardRequests(context, page) {
  const guard = getNetworkGuard();
  const hostCache = new Map();
  const mainPageUrls = [];
  const redirectChecks = [];
  let blocked = 0;
  let mainResponse = null;

  // one DNS lookup per host and port per scan
  function isAllowed(url) {
    const key = url.protocol + '//' + url.host;
    if (!hostCache.has(key)) hostCache.set(key, guard.isAllowedUrl(url.href));
    return hostCache.get(key);
  }

  async function decide(request) {
    let url;
    try {
      url = new URL(request.url());
    } catch {
      return 'block';
    }
    if (!ALLOWED_PROTOCOLS.has(url.protocol)) return 'block';
    if ((url.protocol === 'http:' || url.protocol === 'https:') && !(await isAllowed(url))) return 'block';
    if (BLOCKED_RESOURCE_TYPES.has(request.resourceType())) return 'skip';
    return 'allow';
  }

  await context.route('**/*', async (route) => {
    try {
      const decision = await decide(route.request());
      if (decision === 'block') blocked++;
      if (decision === 'allow') await route.continue();
      else await route.abort('blockedbyclient');
    } catch {
      // the scan finished or timed out while this request was waiting
    }
  });

  page.on('request', (request) => {
    if (isMainFrameNavigation(request, page)) mainPageUrls.push(request.url());

    // a redirect: the guard has already decided, count it if it was blocked
    if (request.redirectedFrom() && !isMainFrameNavigation(request, page)) {
      redirectChecks.push(
        isAllowed(new URL(request.url())).then((ok) => {
          if (!ok) blocked++;
        }),
      );
    }
  });

  page.on('response', (response) => {
    const status = response.status();
    if (status >= 300 && status < 400) return;
    if (isMainFrameNavigation(response.request(), page)) mainResponse = response;
  });

  return {
    async mainPageWasBlocked() {
      for (const pageUrl of mainPageUrls) {
        if (!(await isAllowed(new URL(pageUrl)))) return true;
      }
      return false;
    },
    lastMainResponse: () => mainResponse,
    async blockedCount() {
      await Promise.all(redirectChecks);
      return blocked;
    },
  };
}
