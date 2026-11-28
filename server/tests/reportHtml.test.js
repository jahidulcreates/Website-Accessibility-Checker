import { describe, expect, it } from 'vitest';
import { escapeHtml, reportHtml } from '../src/export/reportHtml.js';
import { sampleReport } from './fixtures/sampleReport.js';

describe('escapeHtml', () => {
  it('escapes the characters that matter in HTML', () => {
    expect(escapeHtml(`<a href="x" title='y'>&</a>`)).toBe(
      '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;',
    );
  });
});

describe('reportHtml', () => {
  it('escapes a snippet with <script> so it shows as text', () => {
    const report = sampleReport();
    report.issues[0].htmlSnippet = '<script>alert("hacked")</script>';
    report.issues[1].message = '<img src=x onerror=alert(1)>';

    const html = reportHtml(report);

    expect(html).toContain('&lt;script&gt;alert(&quot;hacked&quot;)&lt;/script&gt;');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<img');
  });

  it('has the title, summary, rules in order and the footer note', () => {
    const html = reportHtml(sampleReport());

    expect(html).toContain('<h1>Accessibility Report</h1>');
    expect(html).toContain('https://example.com/shop');
    expect(html).toContain('Score 87 out of 100, grade B');
    expect(html.indexOf('Color contrast')).toBeLessThan(html.indexOf('Link text'));
    expect(html.indexOf('Link text')).toBeLessThan(html.indexOf('Page language'));
    expect(html).toContain('Severity: serious');
    expect(html).toContain('Automated checks cover part of WCAG 2.2. Manual testing is still needed.');
  });
});
