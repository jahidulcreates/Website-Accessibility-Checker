import { afterEach, describe, expect, it } from 'vitest';
import { chromiumArgs } from '../src/browser.js';
import { getTimeouts } from '../src/config.js';

const NAMES = ['SCAN_TIMEOUT_MS', 'NAV_TIMEOUT_MS', 'LOAD_WAIT_MS', 'NETWORK_IDLE_MS', 'PDF_TIMEOUT_MS'];
const saved = Object.fromEntries(NAMES.map((name) => [name, process.env[name]]));

afterEach(() => {
  for (const name of NAMES) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
});

describe('getTimeouts', () => {
  it('uses the old hardcoded values when nothing is set', () => {
    for (const name of NAMES) delete process.env[name];
    expect(getTimeouts()).toEqual({
      scanMs: 15000,
      navMs: 30000,
      loadWaitMs: 10000,
      networkIdleMs: 5000,
      pdfMs: 15000,
    });
  });

  it('reads every timeout from the environment', () => {
    process.env.SCAN_TIMEOUT_MS = '30000';
    process.env.NAV_TIMEOUT_MS = '25000';
    process.env.LOAD_WAIT_MS = '12000';
    process.env.NETWORK_IDLE_MS = '8000';
    process.env.PDF_TIMEOUT_MS = '40000';
    expect(getTimeouts()).toEqual({
      scanMs: 30000,
      navMs: 25000,
      loadWaitMs: 12000,
      networkIdleMs: 8000,
      pdfMs: 40000,
    });
  });

  it('falls back to the default for empty, zero, negative or non-numbers', () => {
    for (const value of ['', '0', '-5', 'abc']) {
      process.env.SCAN_TIMEOUT_MS = value;
      expect(getTimeouts().scanMs).toBe(15000);
    }
  });
});

describe('chromiumArgs', () => {
  it('always adds the low-memory flags', () => {
    const args = chromiumArgs(false);
    expect(args).toEqual(expect.arrayContaining(['--disable-dev-shm-usage', '--disable-gpu']));
    expect(args).not.toContain('--no-sandbox');
  });

  it('adds --no-sandbox only when the sandbox is off, and never --no-zygote', () => {
    expect(chromiumArgs(true)).toContain('--no-sandbox');
    expect(chromiumArgs(true)).not.toContain('--no-zygote');
    expect(chromiumArgs(false)).not.toContain('--no-zygote');
  });
});
