import { HttpError } from './errors.js';

// How long an extra request waits for a free slot before it gets a 503.
export const WAIT_LIMIT_MS = 10000;
export const BUSY_MESSAGE = 'The server is busy, try again in a moment.';

// A tiny semaphore: at most `max` tasks run at the same time.
// Extra tasks wait in line, and give up with a 503 after `waitMs`.
export function createLimiter(max, waitMs = WAIT_LIMIT_MS) {
  let active = 0;
  const waiting = [];

  function acquire() {
    if (active < max) {
      active++;
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const entry = {
        start: resolve,
        timer: setTimeout(() => {
          waiting.splice(waiting.indexOf(entry), 1);
          reject(new HttpError(503, BUSY_MESSAGE));
        }, waitMs),
      };
      waiting.push(entry);
    });
  }

  // a finished task hands its slot straight to the next one in line
  function release() {
    const next = waiting.shift();
    if (next) {
      clearTimeout(next.timer);
      next.start();
    } else {
      active--;
    }
  }

  return {
    async run(task) {
      await acquire();
      try {
        return await task();
      } finally {
        release();
      }
    },
    get active() {
      return active;
    },
    get waiting() {
      return waiting.length;
    },
  };
}

function readLimit(name, fallback) {
  const value = Number.parseInt(process.env[name], 10);
  return value > 0 ? value : fallback;
}

// Created on first use, so the values from .env are already loaded.
let scanLimiter;
let pdfLimiter;

export function getScanLimiter() {
  scanLimiter ??= createLimiter(readLimit('MAX_CONCURRENT_SCANS', 3));
  return scanLimiter;
}

export function getPdfLimiter() {
  pdfLimiter ??= createLimiter(readLimit('MAX_CONCURRENT_PDFS', 2));
  return pdfLimiter;
}
