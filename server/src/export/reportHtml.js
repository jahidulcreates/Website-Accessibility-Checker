// Builds the HTML that is printed to PDF. Snippets and messages come from the
// scanned page, so every value goes through escapeHtml before it is inserted.

const SEVERITIES = ['critical', 'serious', 'moderate', 'minor'];
const STATUSES = ['passed', 'failed', 'review', 'error'];

const STATUS_NAMES = {
  passed: 'Passed',
  failed: 'Failed',
  review: 'Needs review',
  error: 'Could not run',
};

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(value) {
  const date = new Date(value);
  if (isNaN(date.getTime())) return 'Unknown';
  return date.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
}

function countStatuses(rules) {
  const counts = { passed: 0, failed: 0, review: 0, error: 0 };
  for (const rule of rules) {
    if (counts[rule.status] !== undefined) counts[rule.status]++;
  }
  return counts;
}

function issueHtml(issue) {
  return `
      <li class="issue">
        <p class="issue-message">${escapeHtml(issue.message)}</p>
        <p>
          <span class="badge">Severity: ${escapeHtml(issue.severity)}</span>
          <span class="badge">WCAG ${escapeHtml(issue.wcagCriterion)}</span>
          ${issue.needsReview ? '<span class="badge">Check manually</span>' : ''}
        </p>
        <p><strong>Selector:</strong> <code>${escapeHtml(issue.selector)}</code></p>
        <pre class="snippet">${escapeHtml(issue.htmlSnippet)}</pre>
        <p><strong>How to fix:</strong> ${escapeHtml(issue.fix)}</p>
      </li>`;
}

function ruleHtml(rule, issues) {
  const showIssues = (rule.status === 'failed' || rule.status === 'review') && issues.length > 0;
  const issueCount = rule.issueCount ?? issues.length;

  return `
    <section class="rule">
      <h3>${escapeHtml(rule.name)}</h3>
      <p class="rule-info">
        WCAG ${escapeHtml(rule.wcagCriterion)} | Level ${escapeHtml(rule.level)} |
        Status: <strong>${escapeHtml(STATUS_NAMES[rule.status] || rule.status)}</strong> |
        ${escapeHtml(issueCount)} ${issueCount === 1 ? 'issue' : 'issues'}
      </p>
      <p><strong>How to fix:</strong> ${escapeHtml(rule.fix)}</p>
      <p><strong>More information:</strong> ${escapeHtml(rule.helpUrl)}</p>
      ${showIssues ? '<ul class="issues">' + issues.map(issueHtml).join('') + '</ul>' : ''}
    </section>`;
}

export function reportHtml(report) {
  const issues = report.issues ?? [];
  const summary = report.summary ?? {};
  const statusCounts = countStatuses(report.rules);

  const severityRows = SEVERITIES.map(
    (severity) => `<tr><th scope="row">${severity}</th><td>${escapeHtml(summary[severity] ?? 0)}</td></tr>`,
  ).join('');

  const statusRows = STATUSES.map(
    (status) => `<tr><th scope="row">${STATUS_NAMES[status]}</th><td>${statusCounts[status]}</td></tr>`,
  ).join('');

  const rules = report.rules
    .map((rule) => ruleHtml(rule, issues.filter((issue) => issue.ruleId === rule.id)))
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Accessibility Report</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; font-size: 11pt; line-height: 1.4; color: #000; }
  h1 { font-size: 20pt; margin: 0 0 8px; }
  h2 { font-size: 15pt; margin: 20px 0 8px; border-bottom: 1px solid #000; }
  h3 { font-size: 13pt; margin: 0 0 4px; }
  p { margin: 4px 0; }
  dl { display: grid; grid-template-columns: max-content 1fr; gap: 2px 12px; }
  dt { font-weight: bold; }
  dd { margin: 0; word-break: break-all; }
  .score { font-size: 16pt; font-weight: bold; }
  .tables { display: flex; gap: 32px; }
  table { border-collapse: collapse; margin: 8px 0; }
  caption { text-align: left; font-weight: bold; white-space: nowrap; }
  th, td { border: 1px solid #555; padding: 3px 8px; text-align: left; }
  .severity-table th { text-transform: capitalize; }
  .rule { border-top: 1px solid #999; padding: 10px 0; }
  .rule-info { color: #333; }
  .issues { list-style: none; padding: 0; }
  .issue { border: 1px solid #999; padding: 8px; margin: 8px 0; break-inside: avoid; }
  .issue-message { font-weight: bold; }
  .badge { display: inline-block; border: 1px solid #000; padding: 0 6px; margin-right: 6px; text-transform: capitalize; }
  code, .snippet { font-family: "Courier New", Courier, monospace; font-size: 9pt; }
  .snippet { background: #f2f2f2; border: 1px solid #ccc; padding: 6px; white-space: pre-wrap; word-break: break-all; margin: 4px 0; }
  .note { margin-top: 24px; border-top: 1px solid #000; padding-top: 8px; font-style: italic; }
</style>
</head>
<body>
  <h1>Accessibility Report</h1>
  <dl>
    <dt>URL</dt><dd>${escapeHtml(report.url)}</dd>
    <dt>Page title</dt><dd>${escapeHtml(report.pageTitle || 'No title')}</dd>
    <dt>Scanned at</dt><dd>${escapeHtml(formatDate(report.scannedAt))}</dd>
  </dl>

  <h2>Summary</h2>
  <p class="score">Score ${escapeHtml(report.score)} out of 100, grade ${escapeHtml(report.grade)}</p>
  <p>${escapeHtml(summary.total ?? issues.length)} issues in total, ${escapeHtml(summary.needsReview ?? 0)} need a manual check.</p>
  <div class="tables">
    <table class="severity-table">
      <caption>Issues by severity</caption>
      <tbody>${severityRows}</tbody>
    </table>
    <table>
      <caption>Rules by status</caption>
      <tbody>${statusRows}</tbody>
    </table>
  </div>

  <h2>Rules</h2>
  ${rules}

  <p class="note">Automated checks cover part of WCAG 2.2. Manual testing is still needed.</p>
</body>
</html>
`;
}
