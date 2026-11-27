import { useRef, useState } from 'react';

function ScanForm({ onScan, loading }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef(null);

  function handleSubmit(event) {
    event.preventDefault();
    const cleanUrl = url.trim();
    const lowerUrl = cleanUrl.toLowerCase();

    if (!lowerUrl.startsWith('http://') && !lowerUrl.startsWith('https://')) {
      setError('Please enter a URL that starts with http:// or https://');
      inputRef.current.focus();
      return;
    }

    setError('');
    onScan(cleanUrl);
  }

  return (
    <form className="scan-form" onSubmit={handleSubmit} noValidate>
      <label htmlFor="url">Website URL</label>
      <div className="scan-row">
        <input
          id="url"
          ref={inputRef}
          type="url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://example.com"
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={error ? 'url-error' : undefined}
        />
        <button type="submit" disabled={loading}>
          {loading ? 'Scanning...' : 'Scan'}
        </button>
      </div>
      {error && (
        <p id="url-error" className="field-error">
          {error}
        </p>
      )}
    </form>
  );
}

export default ScanForm;
