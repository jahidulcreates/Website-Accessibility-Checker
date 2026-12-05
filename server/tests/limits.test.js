import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BUSY_MESSAGE, createLimiter } from '../src/limits.js';

// a task that keeps its slot until we call finish()
function blockingTask() {
  let finish;
  const done = new Promise((resolve) => {
    finish = resolve;
  });
  return { task: () => done, finish };
}

describe('createLimiter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('runs up to the limit at once and makes the 4th scan wait', async () => {
    const limiter = createLimiter(3, 10000);
    const running = [blockingTask(), blockingTask(), blockingTask()];
    const runs = running.map((r) => limiter.run(r.task));

    let fourthStarted = false;
    const fourth = limiter.run(async () => {
      fourthStarted = true;
      return 'fourth done';
    });

    await vi.advanceTimersByTimeAsync(9999);
    expect(limiter.active).toBe(3);
    expect(limiter.waiting).toBe(1);
    expect(fourthStarted).toBe(false);

    // one scan finishes, the waiting one takes its slot
    running[0].finish();
    expect(await fourth).toBe('fourth done');
    expect(limiter.waiting).toBe(0);

    running[1].finish();
    running[2].finish();
    await Promise.all(runs);
    expect(limiter.active).toBe(0);
  });

  it('gives a 503 when no slot frees up within the wait limit', async () => {
    const limiter = createLimiter(3, 10000);
    const running = [blockingTask(), blockingTask(), blockingTask()];
    running.forEach((r) => limiter.run(r.task));

    const fourth = limiter.run(async () => 'never');
    const check = expect(fourth).rejects.toMatchObject({ status: 503, message: BUSY_MESSAGE });

    await vi.advanceTimersByTimeAsync(10000);
    await check;
    expect(limiter.waiting).toBe(0);
    expect(limiter.active).toBe(3);
  });

  it('frees the slot when a task throws', async () => {
    const limiter = createLimiter(1, 10000);
    await expect(limiter.run(async () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    expect(await limiter.run(async () => 'next')).toBe('next');
    expect(limiter.active).toBe(0);
  });
});
