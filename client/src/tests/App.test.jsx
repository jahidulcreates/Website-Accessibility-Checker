import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from '../App';
import mockReport from './mockReport';

// makes fetch return the given result and json body
function mockFetch(ok, body, status = ok ? 200 : 500) {
  globalThis.fetch = vi.fn(() =>
    Promise.resolve({
      ok: ok,
      status: status,
      json: () => Promise.resolve(body),
    }),
  );
}

// types a url and clicks the Scan button
function scan(url) {
  fireEvent.change(screen.getByLabelText('Website URL'), { target: { value: url } });
  fireEvent.click(screen.getByRole('button', { name: 'Scan' }));
}

test('invalid URL shows a validation message and does not call fetch', () => {
  globalThis.fetch = vi.fn();
  render(<App />);

  scan('example.com');

  expect(screen.getByText('Please enter a URL that starts with http:// or https://')).toBeInTheDocument();
  // the only call is the health check on page load
  expect(fetch).not.toHaveBeenCalledWith('/api/scan', expect.anything());
});

// health answers with the given body, the scan never finishes
function mockHealthThenPendingScan(healthBody) {
  globalThis.fetch = vi.fn((url) => {
    if (url === '/api/health') {
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(healthBody) });
    }
    return new Promise(() => {});
  });
}

test('the loading message uses the scan timeout from /api/health', async () => {
  mockHealthThenPendingScan({ status: 'ok', scanTimeoutMs: 30000 });
  render(<App />);

  scan('https://example.com');

  expect(await screen.findByText('Scanning page, this can take up to 30 seconds...')).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledWith('/api/health');
});

test('the loading message says 15 seconds when health has no timeout', async () => {
  mockHealthThenPendingScan({ status: 'ok' });
  render(<App />);

  await waitFor(() => expect(fetch).toHaveBeenCalledWith('/api/health'));
  scan('https://example.com');

  expect(await screen.findByText('Scanning page, this can take up to 15 seconds...')).toBeInTheDocument();
});

test('successful scan shows the score, grade and rule names', async () => {
  mockFetch(true, mockReport);
  render(<App />);

  scan('https://example.com');

  expect(await screen.findByText('72')).toBeInTheDocument();
  expect(screen.getByText('Grade: C')).toBeInTheDocument();
  expect(screen.getByText('2 issues in total, 1 need a manual check.')).toBeInTheDocument();
  expect(screen.getByText('Color contrast')).toBeInTheDocument();
  expect(screen.getByText('Page language')).toBeInTheDocument();
});

test('failed rules are expanded and passed rules are collapsed', async () => {
  mockFetch(true, mockReport);
  render(<App />);

  scan('https://example.com');

  const failedRule = await screen.findByRole('button', { name: /Color contrast/ });
  const passedRule = screen.getByRole('button', { name: /Page language/ });
  expect(failedRule).toHaveAttribute('aria-expanded', 'true');
  expect(passedRule).toHaveAttribute('aria-expanded', 'false');
});

test('issue that needs review shows "Check manually"', async () => {
  mockFetch(true, mockReport);
  render(<App />);

  scan('https://example.com');

  expect(await screen.findByText('Check manually')).toBeInTheDocument();
});

test('shows the error message from the backend', async () => {
  mockFetch(false, { error: 'Failed to load page: net::ERR_NAME_NOT_RESOLVED' });
  render(<App />);

  scan('https://does-not-exist.example');

  expect(await screen.findByText(/Failed to load page: net::ERR_NAME_NOT_RESOLVED/)).toBeInTheDocument();
});

test('shows a friendly message when the server can not be reached', async () => {
  globalThis.fetch = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')));
  render(<App />);

  scan('https://example.com');

  expect(await screen.findByText(/Could not reach the server/)).toBeInTheDocument();
});

test('issues show a "How to fix" line with the fix', async () => {
  mockFetch(true, mockReport);
  render(<App />);

  scan('https://example.com');

  expect(await screen.findAllByText('How to fix:')).toHaveLength(2);
  expect(
    screen.getByText('Darken the text or lighten the background until the contrast is at least 4.5:1.'),
  ).toBeInTheDocument();
});

test('rules link to the W3C criterion page in a new tab', async () => {
  mockFetch(true, mockReport);
  render(<App />);

  scan('https://example.com');

  const link = await screen.findByRole('link', { name: /Learn more about this criterion.*Color contrast/ });
  expect(link).toHaveAttribute('href', 'https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html');
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  expect(link).toHaveTextContent('opens in a new tab');
});

// scan returns the mock report, export calls get the given response
function mockScanThenExport(exportResponse) {
  globalThis.fetch = vi.fn((url) => {
    if (url === '/api/scan') {
      return Promise.resolve({ ok: true, json: () => Promise.resolve(mockReport) });
    }
    return Promise.resolve(exportResponse);
  });
}

test('download buttons appear only after a scan', async () => {
  mockFetch(true, mockReport);
  render(<App />);

  expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Download CSV' })).not.toBeInTheDocument();

  scan('https://example.com');

  expect(await screen.findByRole('button', { name: 'Download PDF' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Download CSV' })).toBeInTheDocument();
});

test('clicking Download CSV posts the report and saves the file', async () => {
  // jsdom has no blob URLs and can't follow download links, so stub them
  URL.createObjectURL = vi.fn(() => 'blob:report');
  URL.revokeObjectURL = vi.fn();
  const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

  mockScanThenExport({
    ok: true,
    headers: new Headers({
      'Content-Disposition': 'attachment; filename="accessibility-report-example.com-2026-11-10.csv"',
    }),
    blob: () => Promise.resolve(new Blob(['csv'], { type: 'text/csv' })),
  });
  render(<App />);

  scan('https://example.com');
  fireEvent.click(await screen.findByRole('button', { name: 'Download CSV' }));

  await waitFor(() => expect(clickSpy).toHaveBeenCalled());
  expect(fetch).toHaveBeenLastCalledWith('/api/export/csv', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(mockReport),
  });
  expect(clickSpy.mock.contexts[0].download).toBe('accessibility-report-example.com-2026-11-10.csv');

  clickSpy.mockRestore();
});

test('export failure shows an error message', async () => {
  mockScanThenExport({
    ok: false,
    headers: new Headers(),
    json: () => Promise.resolve({ error: 'Report has 1001 issues, the export limit is 1000' }),
  });
  render(<App />);

  scan('https://example.com');
  fireEvent.click(await screen.findByRole('button', { name: 'Download PDF' }));

  expect(await screen.findByText(/Report has 1001 issues, the export limit is 1000/)).toBeInTheDocument();
});

test('a 415 shows the server message and a hint to use a normal web page', async () => {
  mockFetch(false, { error: 'This URL is not a web page (application/pdf). Only HTML pages can be scanned.' }, 415);
  render(<App />);

  scan('https://example.com/file.pdf');

  expect(
    await screen.findByText('Error: This URL is not a web page (application/pdf). Only HTML pages can be scanned.'),
  ).toBeInTheDocument();
  expect(
    screen.getByText('Enter the address of a normal web page, not a file such as a PDF or an image.'),
  ).toBeInTheDocument();
});

test('a 503 shows the server message and a hint to wait', async () => {
  mockFetch(false, { error: 'The server is busy, try again in a moment.' }, 503);
  render(<App />);

  scan('https://example.com');

  expect(await screen.findByText('Error: The server is busy, try again in a moment.')).toBeInTheDocument();
  expect(screen.getByText('Too many scans are running right now. Wait a few seconds and try again.')).toBeInTheDocument();
});

test('errors and hints are inside the live region', async () => {
  mockFetch(false, { error: 'Scan timed out after 15s' }, 504);
  const { container } = render(<App />);

  scan('https://example.com');

  const hint = await screen.findByText(/Try a lighter page/);
  expect(container.querySelector('[aria-live="polite"]')).toContainElement(hint);
});

test('scan warnings are shown in plain words in the live region', async () => {
  mockFetch(true, {
    ...mockReport,
    scanWarnings: [
      { type: 'large-page', elementCount: 20012, textElementLimit: 3000 },
      { type: 'blocked-requests', count: 2 },
    ],
  });
  const { container } = render(<App />);

  scan('https://example.com');

  const largePage = await screen.findByText(
    'This page is large, so only the first 3,000 text elements were checked for contrast.',
  );
  expect(screen.getByText('2 requests to private addresses were blocked during the scan.')).toBeInTheDocument();
  expect(container.querySelector('[aria-live="polite"]')).toContainElement(largePage);
});

test('no warning box when the report has no warnings', async () => {
  mockFetch(true, { ...mockReport, scanWarnings: [] });
  render(<App />);

  scan('https://example.com');

  await screen.findByText('Grade: C');
  expect(screen.queryByText('Note about this scan:')).not.toBeInTheDocument();
});
