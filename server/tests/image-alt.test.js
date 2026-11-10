import { chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runRules } from '../src/ruleEngine.js';
import imageAlt from '../src/rules/image-alt.js';

let browser;
let page;

beforeAll(async () => {
  browser = await chromium.launch();
  page = await browser.newPage();
}, 30000);

afterAll(async () => {
  await browser?.close();
});

// Runs through the engine so issues get their final severity.
async function check(body) {
  await page.setContent(`<html lang="en"><body>${body}</body></html>`);
  const { issues, ruleErrors } = await runRules(page, [imageAlt]);
  expect(ruleErrors).toEqual([]);
  return issues;
}

describe('image-alt', () => {
  it('fails an img with no alt', async () => {
    const issues = await check('<img src="a.png">');

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      ruleId: 'image-alt',
      message: 'Image has no alt attribute',
      selector: 'img',
      htmlSnippet: '<img src="a.png">',
      severity: 'critical',
    });
  });

  it('allows empty alt for decorative images', async () => {
    expect(await check('<img src="a.png" alt="">')).toEqual([]);
  });

  it('allows descriptive alt', async () => {
    expect(await check('<img src="a.png" alt="Dog catching a frisbee">')).toEqual([]);
  });

  it('flags generic words and file names as minor', async () => {
    const issues = await check('<img src="a.png" alt="photo"><img src="b.png" alt="IMG_2041.jpg">');

    expect(issues).toHaveLength(2);
    expect(issues.map((i) => i.severity)).toEqual(['minor', 'minor']);
    expect(issues.map((i) => i.selector)).toEqual(['img:nth-of-type(1)', 'img:nth-of-type(2)']);
    expect(issues[0].message).toBe('Alt text "photo" is probably not descriptive');
  });

  it('fails an image button with no alt', async () => {
    const issues = await check('<input type="image" src="go.png">');

    expect(issues).toHaveLength(1);
    expect(issues[0].message).toBe('Image button has no alt text');
  });

  it('fails an svg with role="img" and no name', async () => {
    const issues = await check('<svg role="img" width="10" height="10"><rect width="10" height="10"/></svg>');

    expect(issues).toHaveLength(1);
    expect(issues[0].message).toBe('SVG image has no accessible name');
  });

  it('allows an svg with aria-label', async () => {
    expect(await check('<svg role="img" aria-label="Logo"><rect width="10" height="10"/></svg>')).toEqual([]);
  });

  it('skips aria-hidden images', async () => {
    expect(await check('<img src="a.png" aria-hidden="true">')).toEqual([]);
  });

  it('skips hidden images', async () => {
    expect(await check('<img src="a.png" style="display: none">')).toEqual([]);
  });

  it('cuts the html snippet to 200 characters', async () => {
    const issues = await check(`<img src="${'x'.repeat(300)}.png">`);
    expect(issues[0].htmlSnippet).toHaveLength(200);
  });
});
