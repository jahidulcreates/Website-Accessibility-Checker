import { useEffect, useRef } from 'react';
import ExportButtons from './ExportButtons';

const severities = ['critical', 'serious', 'moderate', 'minor'];

function ReportSummary({ report }) {
  const headingRef = useRef(null);

  // move focus to the heading when a new report is shown
  useEffect(() => {
    headingRef.current.focus();
  }, [report]);

  return (
    <section className="card">
      <h2 ref={headingRef} tabIndex="-1">
        Scan report
      </h2>

      <dl className="page-info">
        <dt>Page title</dt>
        <dd>{report.pageTitle || 'No title'}</dd>
        <dt>URL</dt>
        <dd>{report.url}</dd>
        <dt>Scanned at</dt>
        <dd>{new Date(report.scannedAt).toLocaleString()}</dd>
        <dt>Scan took</dt>
        <dd>{(report.durationMs / 1000).toFixed(1)} seconds</dd>
      </dl>

      <div className="score-box">
        <p className="score">
          Score <span className="score-number">{report.score}</span> out of 100
        </p>
        <p className="grade">Grade: {report.grade}</p>
      </div>

      <h3>Issues by severity</h3>
      <ul className="severity-counts">
        {severities.map((severity) => (
          <li key={severity}>
            <span className={'severity severity-' + severity}>{severity}</span> {report.summary[severity]}
          </li>
        ))}
      </ul>
      <p>
        {report.summary.total} issues in total, {report.summary.needsReview} need a manual check.
      </p>

      <h3>Download the report</h3>
      <ExportButtons report={report} />
    </section>
  );
}

export default ReportSummary;
