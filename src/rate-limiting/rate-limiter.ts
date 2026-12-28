export interface RateLimiter {
  /**
   * Resolves when the next request may be issued. The pacing state belongs to
   * the instance, so independent instances never share a single rate budget.
   */
  throttle(): Promise<void>;
}
