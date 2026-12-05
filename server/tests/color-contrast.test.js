import { chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runRules } from '../src/ruleEngine.js';
import colorContrast from '../src/rules/color-contrast.js';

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
  await page.setContent(`<html lang="en"><body style="font-size: 16px">${body}</body></html>`);
  const { issues, ruleErrors } = await runRules(page, [colorContrast]);
  expect(ruleErrors).toEqual([]);
  return issues;
}

describe('color-contrast', () => {
  it('passes black text on white', async () => {
    expect(await check('<p style="color: #000">Readable</p>')).toEqual([]);
  });

  it('fails #999 text on white at 16px', async () => {
    const issues = await check('<p style="color: #999">Too light</p>');

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      ruleId: 'color-contrast',
      message: 'Contrast ratio 2.85:1 is below the required 4.5:1',
      selector: 'p',
      htmlSnippet: '<p style="color: #999">Too light</p>',
      severity: 'serious',
      wcagCriterion: '1.4.3',
      level: 'AA',
      details: {
        foreground: '#999999',
        background: '#ffffff',
        ratio: 2.85,
        required: 4.5,
        fontSize: 16,
        fontWeight: 400,
        isLargeText: false,
      },
    });
    expect(issues[0].needsReview).toBeUndefined();
  });

  it('passes #777 text on white at 24px (large text)', async () => {
    expect(await check('<p style="color: #777; font-size: 24px">Big heading</p>')).toEqual([]);
  });

  it('blends a semi-transparent parent background', async () => {
    // rgba(0,0,0,0.5) over white is #808080; white text on that is about 3.98:1
    const issues = await check(
      '<div style="background: rgba(0, 0, 0, 0.5)"><p style="color: #fff">On gray</p></div>' +
        '<div style="background: rgba(0, 0, 0, 0.5)"><p style="color: #000">Dark on gray</p></div>',
    );

    expect(issues).toHaveLength(1);
    expect(issues[0].details).toMatchObject({ foreground: '#ffffff', background: '#808080', ratio: 3.98 });
  });

  it('asks for manual review over a background image', async () => {
    const issues = await check(
      '<div style="background-image: linear-gradient(red, blue)"><p style="color: #000">Hero text</p></div>',
    );

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      message: 'Text is over a background image, check contrast manually',
      severity: 'minor',
      needsReview: true,
    });
  });

  it('skips aria-hidden and hidden text', async () => {
    const issues = await check(
      '<p style="color: #ccc" aria-hidden="true">Decoration</p>' +
        '<p style="color: #ccc; display: none">Hidden</p>' +
        '<p style="color: #ccc; visibility: hidden">Invisible</p>',
    );
    expect(issues).toEqual([]);
  });

  it('skips disabled controls and transparent text', async () => {
    const issues = await check(
      '<button disabled style="color: #ccc">Off</button><p style="color: transparent">Clear</p>',
    );
    expect(issues).toEqual([]);
  });

  it('caps the report at 50 issues plus a summary', async () => {
    const issues = await check('<p style="color: #999">Light</p>'.repeat(60));

    expect(issues).toHaveLength(51);
    expect(issues.slice(0, 50).every((i) => i.severity === 'serious')).toBe(true);
    expect(issues[50]).toMatchObject({
      message: '10 more contrast issues were found but not listed',
      selector: 'html',
      severity: 'minor',
    });
  });

  it('only checks the first maxTextElements text elements when the scanner asks', async () => {
    await page.setContent(
      `<html lang="en"><body>${'<p style="color: #000">Fine</p>'.repeat(3)}${'<p style="color: #999">Light</p>'.repeat(5)}</body></html>`,
    );
    const { issues } = await runRules(page, [colorContrast], { maxTextElements: 4 });

    // elements 1-3 pass, element 4 fails, elements 5-8 are not checked
    expect(issues).toHaveLength(1);
    expect(issues[0].selector).toBe('p:nth-of-type(4)');
  });
});
