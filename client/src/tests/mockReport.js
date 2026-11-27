// a fake report used in the tests, so we don't need the real backend
const mockReport = {
  url: 'https://example.com/',
  scannedAt: '2026-11-10T09:00:00.000Z',
  durationMs: 1830,
  pageTitle: 'Example Domain',
  score: 72,
  grade: 'C',
  summary: { total: 2, critical: 0, serious: 1, moderate: 0, minor: 1, needsReview: 1 },
  rules: [
    { id: 'color-contrast', name: 'Color contrast', wcagCriterion: '1.4.3', level: 'AA', status: 'failed', issueCount: 2 },
    { id: 'html-lang', name: 'Page language', wcagCriterion: '3.1.1', level: 'A', status: 'passed', issueCount: 0 },
  ],
  issues: [
    {
      ruleId: 'color-contrast',
      message: 'Contrast ratio 2.85:1 is below the required 4.5:1',
      selector: 'body > p',
      htmlSnippet: '<p style="color: #999">Light text</p>',
      wcagCriterion: '1.4.3',
      level: 'AA',
      severity: 'serious',
      details: { foreground: '#999999', background: '#ffffff', ratio: 2.85, required: 4.5 },
    },
    {
      ruleId: 'color-contrast',
      message: 'Text is over a background image, check contrast manually',
      selector: 'div.hero > h2',
      htmlSnippet: '<h2>Welcome</h2>',
      wcagCriterion: '1.4.3',
      level: 'AA',
      severity: 'minor',
      needsReview: true,
      details: { foreground: '#ffffff', background: null, ratio: null, required: 3 },
    },
  ],
  ruleErrors: [],
};

export default mockReport;
