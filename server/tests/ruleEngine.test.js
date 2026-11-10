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
});
