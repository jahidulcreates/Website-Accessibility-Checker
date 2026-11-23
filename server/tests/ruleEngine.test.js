import { describe, expect, it } from 'vitest';
import { runRules } from '../src/ruleEngine.js';

const issue = { ruleId: 'fake', message: 'problem', selector: 'img', htmlSnippet: '<img>' };

const fakeRule = {
  id: 'fake',
  wcagCriterion: '1.1.1',
  level: 'A',
  severity: 'critical',
  run: async () => [issue, { ...issue, severity: 'minor' }],
};

describe('runRules', () => {
  it('uses issue severity over the rule default', async () => {
    const { issues } = await runRules(null, [fakeRule]);
    expect(issues.map((i) => i.severity)).toEqual(['critical', 'minor']);
  });

  it('uses issue wcagCriterion over the rule default', async () => {
    const rule = { ...fakeRule, run: async () => [issue, { ...issue, wcagCriterion: '3.3.2' }] };
    const { issues } = await runRules(null, [rule]);
    expect(issues.map((i) => i.wcagCriterion)).toEqual(['1.1.1', '3.3.2']);
  });

  it('uses issue level over the rule default', async () => {
    const rule = { ...fakeRule, run: async () => [issue, { ...issue, wcagCriterion: '2.4.6', level: 'AA' }] };
    const { issues } = await runRules(null, [rule]);
    expect(issues.map((i) => i.level)).toEqual(['A', 'AA']);
  });

  it('passes needsReview and details through unchanged', async () => {
    const details = { ratio: 2.85, required: 4.5 };
    const rule = { ...fakeRule, run: async () => [{ ...issue, needsReview: true, details }] };
    const { issues } = await runRules(null, [rule]);
    expect(issues[0].needsReview).toBe(true);
    expect(issues[0].details).toEqual(details);
  });
});
