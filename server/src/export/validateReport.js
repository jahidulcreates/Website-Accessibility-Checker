import { HttpError } from '../errors.js';

export const MAX_EXPORT_ISSUES = 1000;

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Checks that the body looks like a report from /api/scan before we export it.
// Returns the report with issues always set to an array.
export function validateReport(body) {
  if (!isObject(body)) {
    throw new HttpError(400, 'Request body must be a report object from /api/scan');
  }

  const missing = [];
  if (typeof body.url !== 'string' || body.url.trim() === '') missing.push('url');
  if (!Array.isArray(body.rules)) missing.push('rules');
  if (!isObject(body.summary)) missing.push('summary');
  if (missing.length) {
    throw new HttpError(400, 'Invalid report: missing or invalid ' + missing.join(', '));
  }

  const issues = body.issues ?? [];
  if (!Array.isArray(issues)) {
    throw new HttpError(400, 'Invalid report: issues must be an array');
  }
  if (issues.length > MAX_EXPORT_ISSUES) {
    throw new HttpError(413, 'Report has ' + issues.length + ' issues, the export limit is ' + MAX_EXPORT_ISSUES);
  }

  return { ...body, issues: issues };
}

// accessibility-report-<hostname>-<YYYY-MM-DD>.<extension>
export function exportFilename(report, extension) {
  let hostname = 'page';
  try {
    hostname = new URL(report.url).hostname || 'page';
  } catch {
    // keep "page" if the url can't be parsed
  }
  // only safe characters, so the name can't break the Content-Disposition header
  hostname = hostname.toLowerCase().replace(/[^a-z0-9.-]/g, '_');

  let date = new Date(report.scannedAt);
  if (isNaN(date.getTime())) date = new Date();
  const day = date.toISOString().slice(0, 10);

  return 'accessibility-report-' + hostname + '-' + day + '.' + extension;
}
