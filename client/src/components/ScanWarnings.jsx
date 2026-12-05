// turns 3000 into "3,000"
function formatNumber(number) {
  return Number(number).toLocaleString('en-US');
}

// the server sends warnings as data, this turns them into plain sentences
function warningText(warning) {
  if (warning.type === 'large-page') {
    return (
      'This page is large, so only the first ' +
      formatNumber(warning.textElementLimit) +
      ' text elements were checked for contrast.'
    );
  }
  if (warning.type === 'blocked-requests') {
    const count = warning.count;
    return count === 1
      ? '1 request to a private address was blocked during the scan.'
      : formatNumber(count) + ' requests to private addresses were blocked during the scan.';
  }
  return null;
}

function ScanWarnings({ warnings }) {
  const texts = (warnings || []).map(warningText).filter(Boolean);
  if (texts.length === 0) return null;

  return (
    <div className="message warning">
      <p className="warning-title">Note about this scan:</p>
      <ul>
        {texts.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
    </div>
  );
}

export default ScanWarnings;
