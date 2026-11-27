import RuleItem from './RuleItem';

function RuleList({ rules, issues }) {
  return (
    <section className="card">
      <h2>Rules</h2>
      <ul className="rule-list">
        {rules.map((rule) => {
          const ruleIssues = issues.filter((issue) => issue.ruleId === rule.id);
          return <RuleItem key={rule.id} rule={rule} issues={ruleIssues} />;
        })}
      </ul>
    </section>
  );
}

export default RuleList;
