import { chromium } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runRules } from '../src/ruleEngine.js';
import formLabel from '../src/rules/form-label.js';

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
  const { issues, ruleErrors } = await runRules(page, [formLabel]);
  expect(ruleErrors).toEqual([]);
  return issues;
}

describe('form-label', () => {
  it('passes an input with label[for]', async () => {
    expect(await check('<label for="name">Name</label><input id="name">')).toEqual([]);
  });

  it('passes an input wrapped in a label', async () => {
    expect(await check('<label>Name <input></label>')).toEqual([]);
  });

  it('passes an input with aria-label', async () => {
    expect(await check('<input aria-label="Search">')).toEqual([]);
  });

  it('passes an input with aria-labelledby to a real element', async () => {
    expect(await check('<span id="lbl">Email</span><input aria-labelledby="lbl">')).toEqual([]);
  });

  it('fails an input with no label', async () => {
    const issues = await check('<input type="text">');

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      ruleId: 'form-label',
      message: 'Form field has no label',
      selector: 'input',
      htmlSnippet: '<input type="text">',
      severity: 'critical',
      wcagCriterion: '4.1.2',
    });
  });

  it('flags a placeholder used instead of a label', async () => {
    const issues = await check('<input placeholder="Your name">');

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      message: 'Placeholder is used instead of a label',
      severity: 'serious',
      wcagCriterion: '3.3.2',
    });
  });

  it('fails aria-labelledby pointing to a missing id', async () => {
    const issues = await check('<input aria-labelledby="nope">');

    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      message: 'aria-labelledby references a missing element',
      severity: 'critical',
    });
  });

  it('skips hidden inputs and submit buttons', async () => {
    expect(await check('<input type="hidden" name="token"><input type="submit">')).toEqual([]);
  });

  it('fails a select and a textarea with no label', async () => {
    const issues = await check('<select><option>One</option></select><textarea></textarea>');

    expect(issues).toHaveLength(2);
    expect(issues.map((i) => i.selector)).toEqual(['select', 'textarea']);
  });

  it('does not count option text inside a wrapping label', async () => {
    const issues = await check('<label><select><option>One</option></select></label>');
    expect(issues).toHaveLength(1);
  });

  it('skips invisible and aria-hidden fields', async () => {
    expect(await check('<input style="display: none"><div aria-hidden="true"><input></div>')).toEqual([]);
  });
});
