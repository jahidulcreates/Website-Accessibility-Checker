import { useState } from 'react';
import ScanForm from './components/ScanForm';
import ReportSummary from './components/ReportSummary';
import RuleList from './components/RuleList';

function App() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function scanPage(url) {
    setLoading(true);
    setError('');
    setReport(null);

    try {
      const response = await fetch('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: url }),
      });
      const data = await response.json();

      if (response.ok) {
        setReport(data);
      } else {
        setError(data.error || 'Something went wrong, please try again.');
      }
    } catch (err) {
      // fetch fails (or the answer is not JSON) when the server is not running
      setError('Could not reach the server. Make sure it is running and try again.');
    }

    setLoading(false);
  }

  return (
    <div className="container">
      <header>
        <h1>Website Accessibility Checker</h1>
        <p>Check a web page against WCAG 2.2 level A and AA.</p>
      </header>

      <main>
        <ScanForm onScan={scanPage} loading={loading} />

        {/* always on the page so screen readers announce what we put inside */}
        <div aria-live="polite">
          {loading && <p className="message">Scanning page, this can take up to 15 seconds...</p>}
          {error && <p className="message error">Error: {error}</p>}
        </div>

        {report && (
          <>
            <ReportSummary report={report} />
            <RuleList rules={report.rules} issues={report.issues} />
          </>
        )}
      </main>
    </div>
  );
}

export default App;
