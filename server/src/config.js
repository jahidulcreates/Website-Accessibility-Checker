// Settings read from environment variables (server/.env locally, the
// dashboard on Render). They are read on every call, so tests can change
// process.env and see the new value.

function readPositiveInt(name, fallback) {
  const value = Number.parseInt(process.env[name], 10);
  return value > 0 ? value : fallback;
}

// All times are in milliseconds. Raise them on a slow server.
export function getTimeouts() {
  return {
    // the whole scan, after this the client gets a 504
    scanMs: readPositiveInt('SCAN_TIMEOUT_MS', 15000),
    // loading the page's HTML (page.goto), 30 s is Playwright's own default.
    // The scan timeout still applies, so this only matters when it is lower.
    navMs: readPositiveInt('NAV_TIMEOUT_MS', 30000),
    // after the HTML is ready, how long to wait for the page's 'load' event
    // (all scripts, styles and frames). The scan goes on without it after this.
    loadWaitMs: readPositiveInt('LOAD_WAIT_MS', 10000),
    // extra wait for the network to go quiet after that
    networkIdleMs: readPositiveInt('NETWORK_IDLE_MS', 5000),
    // each step of rendering a PDF export
    pdfMs: readPositiveInt('PDF_TIMEOUT_MS', 15000),
  };
}

export function isProduction() {
  return process.env.NODE_ENV === 'production';
}

// CHROMIUM_NO_SANDBOX=true turns off Chromium's sandbox. Needed on hosts
// like Render where the sandbox can't start, never needed on Windows or macOS.
export function chromiumNoSandbox() {
  return process.env.CHROMIUM_NO_SANDBOX === 'true';
}
