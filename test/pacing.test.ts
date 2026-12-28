import { describe, expect, it } from 'vitest';
import {
  PageArchiveError,
  PageFetchError,
  RetryPolicy,
  ThrottleRateLimiter,
} from '../src/index.js';

async function elapsedMs(task: () => Promise<unknown>): Promise<number> {
  const startedAt = performance.now();
  await task();

  return performance.now() - startedAt;
}

describe.concurrent('ThrottleRateLimiter', () => {
  it('lets the first request through at once', async ({ expect }) => {
    expect(await elapsedMs(() => new ThrottleRateLimiter().throttle())).toBeLessThan(100);
  });

  it('keeps requests that arrive together apart, in the order they came', async ({ expect }) => {
    const rateLimiter = new ThrottleRateLimiter(1000);
    const passed: { name: string; at: number }[] = [];

    await Promise.all(
      ['a', 'b', 'c'].map(async (name) => {
        await rateLimiter.throttle();
        passed.push({ name, at: performance.now() });
      }),
    );

    const [a, b, c] = passed.map(({ at }) => at) as [number, number, number];
    expect(passed.map(({ name }) => name)).toEqual(['a', 'b', 'c']);
    // The clock is read just after each turn, so allow for the time in between.
    expect(b - a).toBeGreaterThan(990);
    expect(c - b).toBeGreaterThan(990);
  });

  it('shares nothing with another instance', async ({ expect }) => {
    await new ThrottleRateLimiter(1500).throttle();

    expect(await elapsedMs(() => new ThrottleRateLimiter().throttle())).toBeLessThan(100);
  });

  it.each([-1, 0, 999, Number.NaN])('refuses an interval of %d ms', (minIntervalMs) => {
    expect(() => new ThrottleRateLimiter(minIntervalMs)).toThrow(RangeError);
  });
});

describe('RetryPolicy', () => {
  /** Fails as often as it is told, and then returns how often it was called. */
  function failing(times: number, error: Error): { calls: number; run: () => Promise<number> } {
    const task = {
      calls: 0,
      run: async () => {
        task.calls++;

        if (task.calls <= times) {
          throw error;
        }

        return task.calls;
      },
    };

    return task;
  }

  const retryPolicy = new RetryPolicy({ maxAttempts: 3, retryDelayMs: 0 });

  it('tries again until it succeeds', async () => {
    expect(await retryPolicy.run(failing(2, new PageFetchError('down')).run)).toBe(3);
  });

  it('throws the last error once the attempts are used up', async () => {
    const error = new PageFetchError('down');
    const task = failing(99, error);

    await expect(retryPolicy.run(task.run)).rejects.toBe(error);
    expect(task.calls).toBe(3);
  });

  it.each([new TypeError('bug'), new PageArchiveError('disk full')])(
    'does not try again after %s',
    async (error) => {
      const task = failing(99, error);

      await expect(retryPolicy.run(task.run)).rejects.toBe(error);
      expect(task.calls).toBe(1);
    },
  );

  it('waits between two attempts', async () => {
    const patient = new RetryPolicy({ maxAttempts: 2, retryDelayMs: 100 });

    expect(
      await elapsedMs(() => patient.run(failing(1, new PageFetchError('down')).run)),
    ).toBeGreaterThan(90);
  });

  it('refuses numbers out of range', () => {
    expect(() => new RetryPolicy({ maxAttempts: 0 })).toThrow(RangeError);
    expect(() => new RetryPolicy({ maxAttempts: 1.5 })).toThrow(RangeError);
    expect(() => new RetryPolicy({ retryDelayMs: -1 })).toThrow(RangeError);
  });
});
