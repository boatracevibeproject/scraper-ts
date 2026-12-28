import { setTimeout as sleep } from 'node:timers/promises';
import { PageFetchError } from '../errors.js';

export interface RetryPolicyOptions {
  /** How many times to try in all, the first one included. 3 by default. */
  readonly maxAttempts?: number;
  /** How long to wait between two attempts. 3000 by default. */
  readonly retryDelayMs?: number;
}

export class RetryPolicy {
  readonly #maxAttempts: number;
  readonly #retryDelayMs: number;

  /**
   * @throws {RangeError}
   */
  constructor({ maxAttempts = 3, retryDelayMs = 3000 }: RetryPolicyOptions = {}) {
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
      throw new RangeError('maxAttempts must be an integer of 1 or greater.');
    }

    if (!Number.isFinite(retryDelayMs) || retryDelayMs < 0) {
      throw new RangeError('retryDelayMs must be 0 or greater.');
    }

    this.#maxAttempts = maxAttempts;
    this.#retryDelayMs = retryDelayMs;
  }

  /**
   * Runs the task again as long as it fails with a {@link PageFetchError} and
   * attempts are left. The last error is thrown as it is.
   */
  async run<T>(task: () => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await task();
      } catch (error) {
        if (!(error instanceof PageFetchError) || attempt >= this.#maxAttempts) {
          throw error;
        }

        await sleep(this.#retryDelayMs);
      }
    }
  }
}
