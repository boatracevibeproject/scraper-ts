/** Japan has no daylight saving time, so its offset from UTC never changes. */
const JAPAN_OFFSET_MS = 9 * 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

const RELATIVE_DAYS: Readonly<Record<string, number>> = { yesterday: -1, today: 0, tomorrow: 1 };

/**
 * Anything that already says which day it means on its own calendar, such as a
 * `Temporal.PlainDate`, a `Temporal.ZonedDateTime` or a Luxon `DateTime`.
 */
export interface CalendarDay {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/**
 * - a string: `2025-01-01`, `2025/01/01`, `20250101`, `yesterday`, `today` or
 *   `tomorrow`, the last three on the Japanese clock
 * - a `Date`: the day it falls on in Japan
 * - a {@link CalendarDay}: the day it names, as it is
 */
export type DateInput = string | Date | CalendarDay;

/**
 * The day it is in Japan at the given instant, as `YYYY-MM-DD`. The days of
 * boatrace.jp are Japanese days, and for the first nine hours of a day in Japan
 * it is still the day before in UTC, so the clock of the process is never used.
 */
export function japaneseDay(instant: Date = new Date()): string {
  return new Date(instant.getTime() + JAPAN_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * @throws {RangeError} when the input is not a day that exists
 */
export function toRaceDate(input: DateInput): string {
  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) {
      throw new RangeError('The date is an invalid Date.');
    }

    return japaneseDay(input);
  }

  if (typeof input !== 'string') {
    return formatDay(input.year, input.month, input.day);
  }

  const relativeDays = RELATIVE_DAYS[input];
  if (relativeDays !== undefined) {
    return japaneseDay(new Date(Date.now() + relativeDays * DAY_MS));
  }

  const match =
    /^(\d{4})([-/])(\d{1,2})\2(\d{1,2})$/.exec(input) ?? /^(\d{4})()(\d{2})(\d{2})$/.exec(input);
  if (match === null) {
    throw new RangeError(
      `Cannot read the date ${JSON.stringify(input)}; give YYYY-MM-DD, yesterday, today, tomorrow or a Date.`,
    );
  }

  return formatDay(Number(match[1]), Number(match[3]), Number(match[4]));
}

function formatDay(year: number, month: number, day: number): string {
  const date = new Date(Date.UTC(year, month - 1, day));

  // Date rolls 2025-02-30 over to March instead of refusing it.
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new RangeError(`There is no such day: ${year}-${month}-${day}.`);
  }

  return date.toISOString().slice(0, 10);
}
