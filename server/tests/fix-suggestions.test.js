import { describe, expect, it } from 'vitest';
import { loadRules } from '../src/ruleEngine.js';

describe('fix suggestions', () => {
  it('every rule exports fix and a W3C Understanding helpUrl', async () => {
    const rules = await loadRules();
    expect(rules.length).toBeGreaterThanOrEqual(6);

    for (const rule of rules) {
      expect(typeof rule.fix, rule.id).toBe('string');
      expect(rule.fix.trim(), rule.id).not.toBe('');
      expect(rule.helpUrl, rule.id).toMatch(/^https:\/\/www\.w3\.org\/WAI\/WCAG22\/Understanding\//);
    }
  });
});
