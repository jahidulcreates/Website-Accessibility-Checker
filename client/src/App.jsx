import { useState } from 'react';
import ScanForm from './components/ScanForm';
import ReportSummary from './components/ReportSummary';
import RuleList from './components/RuleList';
import ScanWarnings from './components/ScanWarnings';

// a short tip shown under the server's error message, per status code
const ERROR_HINTS = {
  415: 'Enter the address of a normal web page, not a file such as a PDF or an image.',
  502: 'Open the URL in your normal browser to check that the page works.',
  503: 'Too many scans are running right now. Wait a few seconds and try again.',
  504: 'The page took too long. Try a lighter page, for example one with less content.',
};

function App() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  // null, or { message, hint }
  const [error, setError] = useState(null);

  async function scanPage(url) {
    setLoading(true);
    setError(null);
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
        setError({
          message: data.error || 'Something went wrong, please try again.',
          hint: ERROR_HINTS[response.status] || '',
        });
      }
    } catch (err) {
      // fetch fails (or the answer is not JSON) when the server is not running
      setError({ message: 'Could not reach the server. Make sure it is running and try again.', hint: '' });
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
          {error && (
            <div className="message error">
              <p>Error: {error.message}</p>
              {error.hint && <p className="hint">{error.hint}</p>}
            </div>
          )}
          {report && <ScanWarnings warnings={report.scanWarnings} />}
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
