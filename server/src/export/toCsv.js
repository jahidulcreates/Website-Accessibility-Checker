// UTF-8 byte order mark, so Excel opens the file as UTF-8
export const BOM = '﻿';

export const CSV_COLUMNS = [
  'rule_id',
  'rule_name',
  'wcag_criterion',
  'level',
  'severity',
  'needs_review',
  'message',
  'selector',
  'html_snippet',
  'fix',
  'help_url',
];

// characters that make Excel and Sheets treat a cell as a formula
const FORMULA_START = ['=', '+', '-', '@'];

// Turns one value into a quoted CSV cell.
export function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);

  // line breaks would split the row in some programs
  text = text.replace(/\r\n|\r|\n/g, ' ');

  // a leading ' makes the spreadsheet show the text instead of running it
  if (FORMULA_START.includes(text.charAt(0))) {
    text = "'" + text;
  }

  return '"' + text.replace(/"/g, '""') + '"';
}

// Turns an array of rows (each an array of values) into CSV text.
export function toCsv(rows) {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

// One row per issue, with the rule's name and help URL looked up from report.rules.
export function reportToCsv(report) {
  const rows = [CSV_COLUMNS];

  for (const issue of report.issues) {
    const rule = report.rules.find((r) => r.id === issue.ruleId) || {};
    rows.push([
      issue.ruleId,
      rule.name,
      issue.wcagCriterion,
      issue.level,
      issue.severity,
      issue.needsReview ? 'yes' : 'no',
      issue.message,
      issue.selector,
      issue.htmlSnippet,
      issue.fix,
      rule.helpUrl,
    ]);
  }

  return BOM + toCsv(rows);
}
