import { setTimeout as sleep } from 'node:timers/promises';
import type { RateLimiter } from './rate-limiter.js';

const MIN_INTERVAL_FLOOR_MS = 1000;

/**
 * Keeps requests at least the given interval apart. Callers that arrive
 * together, as under `Promise.all()`, are let through one by one in the order
 * they came.
 */
export class ThrottleRateLimiter implements RateLimiter {
  readonly minIntervalMs: number;

  #lastTurn: Promise<void> = Promise.resolve();
  #lastCallAt: number | null = null;

  /**
   * @param minIntervalMs 1000 at the least, so that the site is never hammered
   * @throws {RangeError}
   */
  constructor(minIntervalMs: number = MIN_INTERVAL_FLOOR_MS) {
    if (!Number.isFinite(minIntervalMs) || minIntervalMs < MIN_INTERVAL_FLOOR_MS) {
      throw new RangeError(`minIntervalMs must be ${MIN_INTERVAL_FLOOR_MS} or greater.`);
    }

    this.minIntervalMs = minIntervalMs;
  }

  throttle(): Promise<void> {
    this.#lastTurn = this.#lastTurn.then(() => this.#takeTurn());

    return this.#lastTurn;
  }

  async #takeTurn(): Promise<void> {
    if (this.#lastCallAt !== null) {
      const nextCallAt = this.#lastCallAt + this.minIntervalMs;

      // A timer may fire slightly early, so look at the clock again after it.
      for (
        let left = nextCallAt - performance.now();
        left > 0;
        left = nextCallAt - performance.now()
      ) {
        await sleep(Math.ceil(left));
      }
    }

    this.#lastCallAt = performance.now();
  }
}
