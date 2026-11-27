function IssueItem({ issue }) {
  const details = issue.details;
  const showColors = issue.ruleId === 'color-contrast' && details;

  return (
    <li className="issue">
      <p className="issue-message">{issue.message}</p>

      <p className="tags">
        <span className={'severity severity-' + issue.severity}>{issue.severity}</span>
        <span className="tag">WCAG {issue.wcagCriterion}</span>
        {issue.needsReview && <span className="tag review">Check manually</span>}
      </p>

      {issue.fix && (
        <p className="fix">
          <strong>How to fix:</strong> {issue.fix}
        </p>
      )}

      {showColors && (
        <div className="colors">
          <p>
            <span className="swatch" style={{ backgroundColor: details.foreground }} aria-hidden="true"></span>
            Text color: {details.foreground}
          </p>
          {details.background ? (
            <p>
              <span className="swatch" style={{ backgroundColor: details.background }} aria-hidden="true"></span>
              Background: {details.background}
            </p>
          ) : (
            <p>Background: unknown (background image)</p>
          )}
          <p>
            {details.ratio && 'Contrast ratio: ' + details.ratio + ':1, '}
            Required: {details.required}:1
          </p>
        </div>
      )}

      <p className="label">Selector</p>
      <code className="selector">{issue.selector}</code>

      <p className="label">HTML</p>
      <pre className="snippet">
        <code>{issue.htmlSnippet}</code>
      </pre>
    </li>
  );
}

export default IssueItem;
