import { toFloat } from '../text.js';

export interface StartTiming {
  start_timing_source: string | null;
  /** In seconds. Negative for a false start (`F.01`), null for a late one (`L`). */
  start_timing: number | null;
}

export function parseStartTiming(value: string | null): StartTiming {
  if (value === null || !/L|\.\d{2}/.test(value)) {
    return { start_timing_source: value, start_timing: null };
  }

  // The cell may go on behind the timing, with a remark or with blanks.
  const source = value.split(/\s/)[0] ?? value;
  const falseStart = /^F+(.+)$/.exec(source);
  const seconds = toFloat(falseStart?.[1] ?? source);

  return {
    start_timing_source: source,
    start_timing: falseStart !== null && seconds !== null ? -seconds : seconds,
  };
}
