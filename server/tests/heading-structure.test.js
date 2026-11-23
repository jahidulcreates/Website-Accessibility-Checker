import { chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runRules } from '../src/ruleEngine.js';
import headingStructure from '../src/rules/heading-structure.js';

let browser;
let page;

beforeAll(async () => {
  browser = await chromium.launch();
  page = await browser.newPage();
}, 30000);

afterAll(async () => {
  await browser?.close();
});

// Runs through the engine so issues get their final severity and criterion.
async function check(body) {
  await page.setContent(`<html lang="en"><body>${body}</body></html>`);
  const { issues, ruleErrors } = await runRules(page, [headingStructure]);
  expect(ruleErrors).toEqual([]);
  return issues;
}

describe('heading-structure', () => {
  it('passes h1, h2, h3 in order', async () => {
    expect(await check('<h1>Title</h1><h2>Section</h2><h3>Detail</h3>')).toEqual([]);
  });

  it('fails a page with no h1', async () => {
    const issues = await check('<h2>Section</h2>');

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      ruleId: 'heading-structure',
      message: 'Page has no level 1 heading',
      selector: 'html',
      htmlSnippet: '<html lang="en">',
      severity: 'moderate',
      wcagCriterion: '1.3.1',
    });
  });

  it('flags a second h1 as minor', async () => {
    const issues = await check('<h1>One</h1><h1>Two</h1>');

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      message: 'Page has more than one level 1 heading',
      selector: 'h1:nth-of-type(2)',
      severity: 'minor',
    });
  });

  it('flags a skipped level going down', async () => {
    const issues = await check('<h1>Title</h1><h2>Section</h2><h4>Detail</h4>');

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      message: 'Heading level skipped from h2 to h4',
      selector: 'h4',
      severity: 'moderate',
    });
  });

  it('allows going back up a level', async () => {
    expect(await check('<h1>Title</h1><h2>A</h2><h3>B</h3><h4>C</h4><h2>D</h2>')).toEqual([]);
  });

  it('flags an empty heading as serious under 2.4.6', async () => {
    const issues = await check('<h1>Title</h1><h2></h2>');

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      message: 'Heading is empty',
      selector: 'h2',
      severity: 'serious',
      wcagCriterion: '2.4.6',
      level: 'AA',
    });
  });

  it('counts div role="heading" aria-level="1" as an h1', async () => {
    expect(await check('<div role="heading" aria-level="1">Title</div><h2>Section</h2>')).toEqual([]);
  });

  it('ignores a hidden h1', async () => {
    const issues = await check('<h1 style="display: none">Title</h1><h2>Section</h2>');

    expect(issues).toHaveLength(1);
    expect(issues[0].message).toBe('Page has no level 1 heading');
  });
});
