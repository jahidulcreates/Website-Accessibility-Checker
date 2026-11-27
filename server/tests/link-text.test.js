import { chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runRules } from '../src/ruleEngine.js';
import linkText from '../src/rules/link-text.js';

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
  const { issues, ruleErrors } = await runRules(page, [linkText]);
  expect(ruleErrors).toEqual([]);
  return issues;
}

describe('link-text', () => {
  it('passes a link with descriptive text', async () => {
    expect(await check('<a href="/pricing">See our pricing plans</a>')).toEqual([]);
  });

  it('flags "Read more." as a vague link', async () => {
    const issues = await check('<a href="/pricing">Read more.</a>');

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      ruleId: 'link-text',
      message: 'Link text "Read more." doesn\'t describe where it goes',
      selector: 'a',
      severity: 'moderate',
      wcagCriterion: '2.4.4',
      level: 'A',
    });
  });

  it('ignores case and extra spaces in vague text', async () => {
    const issues = await check('<a href="/a">  CLICK   here! </a>');
    expect(issues).toHaveLength(1);
  });

  it('passes vague visible text when aria-label is descriptive', async () => {
    expect(await check('<a href="/pricing" aria-label="Read more about pricing">Read more</a>')).toEqual([]);
  });

  it('passes vague visible text when aria-labelledby is descriptive', async () => {
    const html = '<h2 id="title">Pricing plans</h2><a href="/pricing" aria-labelledby="title">More</a>';
    expect(await check(html)).toEqual([]);
  });

  it('fails an icon link with no text or label as serious 4.1.2', async () => {
    const issues = await check('<a href="/cart"><svg width="16" height="16"><rect width="16" height="16"/></svg></a>');

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      message: 'Link has no text',
      severity: 'serious',
      wcagCriterion: '4.1.2',
    });
    expect(issues[0].fix).toMatch(/aria-label/);
  });

  it('passes a link with an image that has good alt text', async () => {
    expect(await check('<a href="/"><img src="logo.png" alt="Acme home page" width="10" height="10"></a>')).toEqual([]);
  });

  it('skips aria-hidden links', async () => {
    expect(await check('<a href="/a" aria-hidden="true">Read more</a>')).toEqual([]);
  });

  it('checks elements with role="link"', async () => {
    const issues = await check('<span role="link" tabindex="0">here</span>');
    expect(issues).toHaveLength(1);
  });

  it('uses title when there is no other name', async () => {
    expect(await check('<a href="/cart" title="Shopping cart"></a>')).toEqual([]);
  });
});
