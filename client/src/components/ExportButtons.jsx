import { useState } from 'react';

const formats = [
  { id: 'pdf', label: 'PDF' },
  { id: 'csv', label: 'CSV' },
];

// reads the name out of: attachment; filename="accessibility-report-example.com-2026-11-10.csv"
function getFilename(response, format) {
  const header = response.headers.get('Content-Disposition') || '';
  const match = header.match(/filename="?([^";]+)"?/);
  return match ? match[1] : 'accessibility-report.' + format;
}

// makes the browser save the blob as a file
function saveFile(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function ExportButtons({ report }) {
  // the format being downloaded right now, or '' when nothing is running
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function download(format) {
    if (busy) return;
    setBusy(format);
    setError('');

    try {
      const response = await fetch('/api/export/' + format, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(report),
      });

      if (response.ok) {
        saveFile(await response.blob(), getFilename(response, format));
      } else {
        let message = 'Export failed, please try again.';
        try {
          const data = await response.json();
          if (data.error) message = data.error;
        } catch {
          // the error body was not JSON, keep the default message
        }
        setError(message);
      }
    } catch {
      setError('Could not reach the server. Make sure it is running and try again.');
    }

    setBusy('');
  }

  return (
    <div className="export">
      <div className="export-buttons">
        {formats.map((format) => (
          // aria-disabled instead of disabled, so the button keeps keyboard focus while it works
          <button
            key={format.id}
            type="button"
            className="export-button"
            onClick={() => download(format.id)}
            aria-disabled={busy ? 'true' : 'false'}
          >
            {busy === format.id ? 'Preparing ' + format.label + '...' : 'Download ' + format.label}
          </button>
        ))}
      </div>

      {/* always on the page so screen readers announce the error when it appears */}
      <div aria-live="polite">{error && <p className="message error">Export error: {error}</p>}</div>
    </div>
  );
}

export default ExportButtons;
