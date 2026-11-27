import { describe, expect, it } from 'vitest';
import { buildReport, getGrade } from '../src/report.js';

const rules = [
  { id: 'color-contrast', name: 'Color contrast', wcagCriterion: '1.4.3', level: 'AA', severity: 'serious' },
  { id: 'heading-structure', name: 'Heading structure', wcagCriterion: '1.3.1', level: 'A', severity: 'moderate' },
  { id: 'html-lang', name: 'Page language', wcagCriterion: '3.1.1', level: 'A', severity: 'serious' },
  { id: 'image-alt', name: 'Image alt', wcagCriterion: '1.1.1', level: 'A', severity: 'critical' },
];

function makeIssue(ruleId, severity, needsReview) {
  const issue = { ruleId: ruleId, message: 'problem', severity: severity };
  if (needsReview) issue.needsReview = true;
  return issue;
}

function findRule(report, id) {
  return report.rules.find((rule) => rule.id === id);
}

describe('buildReport', () => {
  it('gives 100 and grade A when there are no issues', () => {
    const report = buildReport(rules, [], []);
    expect(report.score).toBe(100);
    expect(report.grade).toBe('A');
    expect(report.rules.every((rule) => rule.status === 'passed')).toBe(true);
  });

  it('takes off 10, 5, 3 and 1 points by severity', () => {
    const issues = [
      makeIssue('image-alt', 'critical'),
      makeIssue('html-lang', 'serious'),
      makeIssue('heading-structure', 'moderate'),
      makeIssue('color-contrast', 'minor'),
    ];
    expect(buildReport(rules, issues, []).score).toBe(100 - 10 - 5 - 3 - 1);
  });

  it('takes off at most 25 points per rule', () => {
    const issues = [];
    for (let i = 0; i < 10; i++) {
      issues.push(makeIssue('image-alt', 'critical'));
    }
    issues.push(makeIssue('html-lang', 'serious'));
    expect(buildReport(rules, issues, []).score).toBe(100 - 25 - 5);
  });

  it('does not go below 0', () => {
    const issues = [];
    for (const rule of rules) {
      for (let i = 0; i < 5; i++) {
        issues.push(makeIssue(rule.id, 'critical'));
      }
    }
    // 4 rules x 25 = 100 points off
    expect(buildReport(rules, issues, []).score).toBe(0);
  });

  it('does not score needsReview issues', () => {
    const issues = [makeIssue('color-contrast', 'minor', true), makeIssue('color-contrast', 'minor', true)];
    const report = buildReport(rules, issues, []);
    expect(report.score).toBe(100);
    expect(findRule(report, 'color-contrast').status).toBe('review');
  });

  it('marks a rule as failed if only some issues need review', () => {
    const issues = [makeIssue('color-contrast', 'minor', true), makeIssue('color-contrast', 'serious')];
    const report = buildReport(rules, issues, []);
    expect(findRule(report, 'color-contrast').status).toBe('failed');
    expect(report.score).toBe(95);
  });

  it('marks a rule that crashed as error', () => {
    const report = buildReport(rules, [], [{ ruleId: 'html-lang', message: 'boom' }]);
    expect(findRule(report, 'html-lang').status).toBe('error');
    expect(report.score).toBe(100);
  });

  it('puts the rule fix on issues that have none and keeps issue-level fixes', () => {
    const withFix = rules.map((rule) => ({ ...rule, fix: rule.id + ' fix', helpUrl: 'https://example.com/' + rule.id }));
    const issues = [makeIssue('image-alt', 'critical'), { ...makeIssue('image-alt', 'minor'), fix: 'own fix' }];
    const report = buildReport(withFix, issues, []);

    expect(report.issues.map((issue) => issue.fix)).toEqual(['image-alt fix', 'own fix']);
    expect(findRule(report, 'image-alt')).toMatchObject({
      fix: 'image-alt fix',
      helpUrl: 'https://example.com/image-alt',
    });
  });

  it('adds rule info and issue counts', () => {
    const issues = [makeIssue('image-alt', 'critical'), makeIssue('image-alt', 'minor')];
    const rule = findRule(buildReport(rules, issues, []), 'image-alt');
    expect(rule).toEqual({
      id: 'image-alt',
      name: 'Image alt',
      wcagCriterion: '1.1.1',
      level: 'A',
      severity: 'critical',
      status: 'failed',
      issueCount: 2,
    });
  });

  it('counts issues by severity in the summary', () => {
    const issues = [
      makeIssue('image-alt', 'critical'),
      makeIssue('image-alt', 'critical'),
      makeIssue('html-lang', 'serious'),
      makeIssue('color-contrast', 'minor', true),
    ];
    expect(buildReport(rules, issues, []).summary).toEqual({
      total: 4,
      critical: 2,
      serious: 1,
      moderate: 0,
      minor: 1,
      needsReview: 1,
    });
  });

  it('sorts rules failed, review, error, passed', () => {
    const issues = [makeIssue('image-alt', 'critical'), makeIssue('color-contrast', 'minor', true)];
    const ruleErrors = [{ ruleId: 'heading-structure', message: 'boom' }];
    const report = buildReport(rules, issues, ruleErrors);
    expect(report.rules.map((rule) => rule.status)).toEqual(['failed', 'review', 'error', 'passed']);
  });

  it('sorts issues by severity and keeps page order otherwise', () => {
    const issues = [
      { ...makeIssue('color-contrast', 'minor'), message: 'first minor' },
      makeIssue('html-lang', 'serious'),
      makeIssue('image-alt', 'critical'),
      { ...makeIssue('color-contrast', 'minor'), message: 'second minor' },
      makeIssue('heading-structure', 'moderate'),
    ];
    const sorted = buildReport(rules, issues, []).issues;
    expect(sorted.map((issue) => issue.severity)).toEqual(['critical', 'serious', 'moderate', 'minor', 'minor']);
    expect(sorted[3].message).toBe('first minor');
    expect(sorted[4].message).toBe('second minor');
  });
});

describe('getGrade', () => {
  it('turns the score into a letter', () => {
    expect(getGrade(95)).toBe('A');
    expect(getGrade(80)).toBe('B');
    expect(getGrade(72)).toBe('C');
    expect(getGrade(60)).toBe('D');
    expect(getGrade(59)).toBe('F');
  });
});
