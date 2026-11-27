// points taken off the score for each issue, based on its severity
const WEIGHTS = {
  critical: 10,
  serious: 5,
  moderate: 3,
  minor: 1,
};

// one rule can take off at most this many points, so one noisy rule
// (like 50 contrast issues) doesn't push the score to 0 on its own
const MAX_PENALTY_PER_RULE = 25;

const SEVERITY_ORDER = ['critical', 'serious', 'moderate', 'minor'];
const STATUS_ORDER = ['failed', 'review', 'error', 'passed'];

// Turns the raw scan result into the report the frontend shows.
export function buildReport(rules, issues, ruleErrors) {
  const ruleResults = [];
  let totalPenalty = 0;

  // every issue gets a fix: its own one if the rule set it, otherwise the rule's
  const issuesWithFix = issues.map((issue) => {
    const rule = rules.find((r) => r.id === issue.ruleId);
    return { ...issue, fix: issue.fix || rule?.fix };
  });

  for (const rule of rules) {
    const ruleIssues = issuesWithFix.filter((issue) => issue.ruleId === rule.id);
    const crashed = ruleErrors.some((error) => error.ruleId === rule.id);

    ruleResults.push({
      id: rule.id,
      name: rule.name,
      wcagCriterion: rule.wcagCriterion,
      level: rule.level,
      severity: rule.severity,
      fix: rule.fix,
      helpUrl: rule.helpUrl,
      status: getStatus(ruleIssues, crashed),
      issueCount: ruleIssues.length,
    });

    totalPenalty += getPenalty(ruleIssues);
  }

  const score = Math.max(0, 100 - totalPenalty);

  return {
    score: score,
    grade: getGrade(score),
    summary: countIssues(issuesWithFix),
    rules: sortRules(ruleResults),
    issues: sortIssues(issuesWithFix),
  };
}

function getStatus(ruleIssues, crashed) {
  if (crashed) return 'error';
  if (ruleIssues.length === 0) return 'passed';
  // only "check manually" issues, so we don't know for sure that it failed
  if (ruleIssues.every((issue) => issue.needsReview)) return 'review';
  return 'failed';
}

// needsReview issues are not scored, a person still has to check them
function getPenalty(ruleIssues) {
  let penalty = 0;
  for (const issue of ruleIssues) {
    if (issue.needsReview) continue;
    penalty += WEIGHTS[issue.severity] || 0;
  }
  return Math.min(penalty, MAX_PENALTY_PER_RULE);
}

function countIssues(issues) {
  const summary = {
    total: issues.length,
    critical: 0,
    serious: 0,
    moderate: 0,
    minor: 0,
    needsReview: 0,
  };

  for (const issue of issues) {
    if (summary[issue.severity] !== undefined) {
      summary[issue.severity]++;
    }
    if (issue.needsReview) {
      summary.needsReview++;
    }
  }

  return summary;
}

// sort() keeps the original order for equal items, so rules with the same
// status stay alphabetical and issues with the same severity stay in page order
function sortRules(ruleResults) {
  return [...ruleResults].sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status));
}

function sortIssues(issues) {
  return [...issues].sort((a, b) => SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity));
}

export function getGrade(score) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}
