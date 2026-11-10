import { chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import htmlLang from '../src/rules/html-lang.js';

let browser;
let page;

beforeAll(async () => {
  browser = await chromium.launch();
  page = await browser.newPage();
}, 30000);

afterAll(async () => {
  await browser?.close();
});

describe('html-lang', () => {
  it('passes when lang is set', async () => {
    await page.setContent('<html lang="en"><body>Hello</body></html>');
    expect(await htmlLang.run(page)).toEqual([]);
  });

  it('fails when lang is missing', async () => {
    await page.setContent('<html><body>Hello</body></html>');
    const issues = await htmlLang.run(page);

    expect(issues).toHaveLength(1);
    expect(issues[0]).toEqual({
      ruleId: 'html-lang',
      message: '<html> is missing a lang attribute',
      selector: 'html',
      htmlSnippet: '<html>',
    });
  });

  it('fails when lang is blank', async () => {
    await page.setContent('<html lang=" "><body>Hello</body></html>');
    const issues = await htmlLang.run(page);

    expect(issues).toHaveLength(1);
    expect(issues[0].message).toBe('<html> has an empty lang attribute');
  });
});
