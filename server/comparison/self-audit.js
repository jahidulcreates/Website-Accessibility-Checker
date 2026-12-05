// Self-audit (NFR3): does our own app meet WCAG 2.x A and AA?
//
// Builds the client (or uses client/dist if it exists), serves it on a random
// local port, opens it in Playwright and checks four states with our six rules
// and with axe-core. Writes comparison/results/self-audit.md.
//
// This is a local dev script. It calls runRules and axe directly and doesn't go
// through the API, so validateUrl (which blocks localhost) is not involved.
//
//   npm run self-audit            uses client/dist if it is there
//   npm run self-audit -- --build builds the client first

import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { loadRules, runRules } from '../src/ruleEngine.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const clientDir = path.resolve(here, '../../client');
const distDir = path.join(clientDir, 'dist');
const outFile = path.join(here, 'results', 'self-audit.md');

const require = createRequire(import.meta.url);
const axePath = require.resolve('axe-core/axe.min.js');
const axeVersion = require('axe-core/package.json').version;
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// Issues we keep on purpose. Each needs a reason, they are listed in the report
// and don't make the script fail. Match on source + id (+ optional selector part).
const KNOWN_EXCEPTIONS = [];

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

// ---------- build and serve the client ----------

function buildClientIfNeeded() {
  const forceBuild = process.argv.includes('--build');
  if (!forceBuild && existsSync(path.join(distDir, 'index.html'))) {
    console.log('Using the existing client/dist (pass --build to rebuild it)');
    return;
  }
  console.log('Building the client...');
  execSync('npm run build', { cwd: clientDir, stdio: 'inherit' });
}

function startStaticServer() {
  const server = http.createServer(async (req, res) => {
    const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.join(distDir, urlPath);
    // stay inside dist, and send index.html for unknown paths (single-page app)
    if (!file.startsWith(distDir) || !existsSync(file) || urlPath.endsWith('/')) {
      file = path.join(distDir, 'index.html');
    }
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': CONTENT_TYPES[path.extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

// ---------- the four states ----------

async function loadMockReport() {
  const file = pathToFileURL(path.join(clientDir, 'src/tests/mockReport.js')).href;
  const { default: mockReport } = await import(file);
  // add warnings so the warning box is audited too
  return {
    ...mockReport,
    scanWarnings: [
      { type: 'large-page', elementCount: 20012, textElementLimit: 3000 },
      { type: 'blocked-requests', count: 2 },
    ],
  };
}

async function openApp(page, appUrl, scanResponse) {
  await page.unroute('**/api/scan').catch(() => {});
  if (scanResponse) {
    await page.route('**/api/scan', (route) => route.fulfill(scanResponse));
  }
  await page.goto(appUrl, { waitUntil: 'networkidle' });
}

async function submit(page, url) {
  await page.fill('#url', url);
  await page.click('button[type=submit]');
}

function states(mockReport) {
  return [
    {
      name: 'Empty form',
      async setup(page, appUrl) {
        await openApp(page, appUrl);
      },
    },
    {
      name: 'Form with a validation error',
      async setup(page, appUrl) {
        await openApp(page, appUrl);
        await submit(page, 'example.com');
        await page.waitForSelector('#url-error');
      },
    },
    {
      name: 'Finished report (all rules expanded)',
      async setup(page, appUrl) {
        await openApp(page, appUrl, { status: 200, contentType: 'application/json', body: JSON.stringify(mockReport) });
        await submit(page, 'https://example.com');
        await page.getByRole('heading', { name: 'Scan report' }).waitFor();
        for (const button of await page.$$('button.rule-button[aria-expanded="false"]')) {
          await button.click();
        }
      },
    },
    {
      name: 'Error message',
      async setup(page, appUrl) {
        const body = { error: "The site blocked our scanner (HTTP 403). Some sites don't allow automated visits." };
        await openApp(page, appUrl, { status: 502, contentType: 'application/json', body: JSON.stringify(body) });
        await submit(page, 'https://example.com');
        await page.waitForSelector('.message.error');
      },
    },
  ];
}

// ---------- checking ----------

async function audit(page, rules) {
  const { issues, ruleErrors } = await runRules(page, rules);

  await page.addScriptTag({ path: axePath });
  const axe = await page.evaluate(async (tags) => {
    const result = await window.axe.run(document, { runOnly: { type: 'tag', values: tags } });
    const simplify = (item) => ({
      id: item.id,
      impact: item.impact,
      help: item.help,
      tags: item.tags.filter((tag) => /^wcag\d/.test(tag)),
      nodes: item.nodes.map((node) => ({ target: node.target.join(' '), summary: node.failureSummary || '' })),
    });
    return { violations: result.violations.map(simplify), incomplete: result.incomplete.map(simplify) };
  }, AXE_TAGS);

  const ours = issues.map((issue) => ({
    source: 'ours',
    id: issue.ruleId,
    severity: issue.severity,
    wcag: issue.wcagCriterion,
    message: issue.message,
    target: issue.selector,
  }));
  const axeIssues = axe.violations.flatMap((v) =>
    v.nodes.map((node) => ({
      source: 'axe',
      id: v.id,
      severity: v.impact,
      wcag: v.tags.join(', '),
      message: v.help,
      target: node.target,
    })),
  );

  for (const issue of [...ours, ...axeIssues]) {
    issue.exception = KNOWN_EXCEPTIONS.find(
      (e) => e.source === issue.source && e.id === issue.id && (!e.target || issue.target.includes(e.target)),
    );
  }

  return { ours, axeIssues, incomplete: axe.incomplete, ruleErrors };
}

// ---------- report ----------

function escapeCell(text) {
  return String(text ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

function issueTable(issues) {
  if (issues.length === 0) return 'No issues.\n';
  const rows = issues.map(
    (i) =>
      `| ${escapeCell(i.id)} | ${escapeCell(i.severity)} | ${escapeCell(i.wcag)} | ${escapeCell(i.message)} | \`${escapeCell(i.target)}\` | ${i.exception ? 'Known exception' : 'Open'} |`,
  );
  return ['| Rule | Severity | WCAG | Problem | Element | Status |', '| --- | --- | --- | --- | --- | --- |', ...rows].join('\n') + '\n';
}

function buildMarkdown(results) {
  const lines = [
    '# Self-audit of the client (NFR3)',
    '',
    `Generated by \`npm run self-audit\` on ${new Date().toISOString().slice(0, 10)}.`,
    '',
    `Checked with our ${results.ruleCount} rules and axe-core ${axeVersion} (tags: ${AXE_TAGS.join(', ')}).`,
    'The client is built and served locally; `/api/scan` is answered with the mock report from',
    '`client/src/tests/mockReport.js` (plus two scan warnings), or with a 502 error for the error state.',
    '',
    '## Summary',
    '',
    '| State | Our checker | axe-core violations | axe-core "needs review" |',
    '| --- | --- | --- | --- |',
    ...results.states.map((s) => `| ${s.name} | ${s.ours.length} | ${s.axeIssues.length} | ${s.incomplete.length} |`),
    '',
  ];

  for (const s of results.states) {
    lines.push(`## ${s.name}`, '');
    if (s.ruleErrors.length) lines.push(`Rules that crashed: ${s.ruleErrors.map((e) => e.ruleId).join(', ')}`, '');
    lines.push('### Our checker', '', issueTable(s.ours));
    lines.push('### axe-core violations', '', issueTable(s.axeIssues));
    lines.push('### axe-core "needs review"', '');
    if (s.incomplete.length === 0) {
      lines.push('Nothing to review.', '');
    } else {
      lines.push('axe could not decide these on its own. They are not failures, but a person should look at them.', '');
      for (const item of s.incomplete) {
        lines.push(`- **${item.id}** (${item.help}): ${item.nodes.map((n) => '`' + n.target + '`').join(', ')}`);
      }
      lines.push('');
    }
  }

  lines.push('## Known exceptions', '');
  if (KNOWN_EXCEPTIONS.length === 0) {
    lines.push('None. Every issue found is either fixed or listed above as open.', '');
  } else {
    for (const e of KNOWN_EXCEPTIONS) {
      lines.push(`- **${e.source} / ${e.id}**${e.target ? ` on \`${e.target}\`` : ''}: ${e.reason}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

// ---------- main ----------

async function main() {
  buildClientIfNeeded();
  const server = await startStaticServer();
  const appUrl = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();

  try {
    const rules = await loadRules();
    const mockReport = await loadMockReport();
    const page = await browser.newPage();
    const results = { ruleCount: rules.length, states: [] };

    for (const state of states(mockReport)) {
      await state.setup(page, appUrl);
      const found = await audit(page, rules);
      results.states.push({ name: state.name, ...found });
      console.log(`${state.name}: ours ${found.ours.length}, axe ${found.axeIssues.length}, axe needs review ${found.incomplete.length}`);
    }

    await mkdir(path.dirname(outFile), { recursive: true });
    await writeFile(outFile, buildMarkdown(results));
    console.log('Wrote ' + path.relative(process.cwd(), outFile));

    const open = results.states.flatMap((s) => [...s.ours, ...s.axeIssues]).filter((i) => !i.exception);
    if (open.length > 0) {
      console.log(`${open.length} open issue(s), see the report`);
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    server.close();
  }
}

await main();
