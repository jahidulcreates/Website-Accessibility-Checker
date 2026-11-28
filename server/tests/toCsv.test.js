import { describe, expect, it } from 'vitest';
import { BOM, CSV_COLUMNS, csvCell, reportToCsv, toCsv } from '../src/export/toCsv.js';
import { sampleReport } from './fixtures/sampleReport.js';

describe('toCsv', () => {
  it('quotes every field and doubles quotes inside', () => {
    expect(toCsv([['a', 'say "hi"', 3]])).toBe('"a","say ""hi""","3"\r\n');
  });

  it('replaces line breaks inside a field with a space', () => {
    expect(csvCell('one\ntwo\r\nthree\rfour')).toBe('"one two three four"');
  });

  it('writes empty cells for null and undefined', () => {
    expect(toCsv([[null, undefined]])).toBe('"",""\r\n');
  });

  it('prefixes cells that start with = + - or @ with a single quote', () => {
    expect(csvCell('=HYPERLINK("http://evil")')).toBe('"\'=HYPERLINK(""http://evil"")"');
    expect(csvCell('+1')).toBe('"\'+1"');
    expect(csvCell('-1')).toBe('"\'-1"');
    expect(csvCell('@SUM(A1)')).toBe('"\'@SUM(A1)"');
    expect(csvCell('a=b')).toBe('"a=b"');
  });
});

describe('reportToCsv', () => {
  it('starts with the BOM and has a header row plus one row per issue', () => {
    const csv = reportToCsv(sampleReport());

    expect(csv.startsWith(BOM)).toBe(true);

    const lines = csv.slice(BOM.length).trimEnd().split('\r\n');
    expect(lines).toHaveLength(1 + 2);
    expect(lines[0]).toBe(CSV_COLUMNS.map((c) => `"${c}"`).join(','));
    expect(lines[0]).toBe(
      '"rule_id","rule_name","wcag_criterion","level","severity","needs_review","message","selector","html_snippet","fix","help_url"',
    );
  });

  it('fills the rule name and help URL from the rules list', () => {
    const lines = reportToCsv(sampleReport()).trimEnd().split('\r\n');
    expect(lines[2]).toBe(
      '"link-text","Link text","2.4.4","A","moderate","no","Link text ""Read more"" doesn\'t describe where it goes","a","<a href=""/pricing"">Read more</a>","Write link text that says where the link goes.","https://www.w3.org/WAI/WCAG22/Understanding/link-purpose-in-context.html"',
    );
  });
});
