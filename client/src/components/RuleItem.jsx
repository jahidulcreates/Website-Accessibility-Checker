import { useState } from 'react';
import IssueItem from './IssueItem';

const statusNames = {
  passed: 'Passed',
  failed: 'Failed',
  review: 'Needs review',
  error: 'Could not run',
};

function RuleItem({ rule, issues }) {
  // failed and review rules start open, passed rules start closed
  const [open, setOpen] = useState(rule.status !== 'passed');

  return (
    <li className="rule">
      <h3>
        <button type="button" className="rule-button" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="rule-name">{rule.name}</span>
          <span className="rule-info">
            WCAG {rule.wcagCriterion} | Level {rule.level} |{' '}
            <span className={'status status-' + rule.status}>{statusNames[rule.status]}</span> |{' '}
            {rule.issueCount} {rule.issueCount === 1 ? 'issue' : 'issues'}
          </span>
          <span className="arrow" aria-hidden="true">
            {open ? '-' : '+'}
          </span>
        </button>
      </h3>

      {open && (
        <div className="rule-body">
          {rule.helpUrl && (
            <p className="help-link">
              <a href={rule.helpUrl} target="_blank" rel="noopener noreferrer">
                Learn more about this criterion
                <span className="visually-hidden">
                  {' '}
                  (WCAG {rule.wcagCriterion}, {rule.name}, opens in a new tab)
                </span>
              </a>
            </p>
          )}
          {rule.status === 'error' && <p>This rule crashed while checking the page, so it was skipped.</p>}
          {rule.status === 'passed' && <p>No issues found for this rule.</p>}
          {issues.length > 0 && (
            <ul className="issue-list">
              {issues.map((issue, index) => (
                <IssueItem key={index} issue={issue} />
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

export default RuleItem;
