import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { japaneseDay, toRaceDate } from '../src/race-date.js';

describe('toRaceDate', () => {
  beforeEach(() => {
    // Already the 29th in Japan, still the 28th in UTC.
    vi.useFakeTimers({ now: new Date('2026-12-29T08:00:00+09:00'), toFake: ['Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ['today', '2026-12-29'],
    ['yesterday', '2026-12-28'],
    ['tomorrow', '2026-12-30'],
    ['2025-01-01', '2025-01-01'],
    ['2025/01/01', '2025-01-01'],
    ['2025-1-2', '2025-01-02'],
    ['20250101', '2025-01-01'],
    ['2024-02-29', '2024-02-29'],
  ])('reads the string %s on the Japanese clock', (input, day) => {
    expect(toRaceDate(input)).toBe(day);
  });

  it('takes the day a Date falls on in Japan', () => {
    expect(toRaceDate(new Date('2025-01-01T14:59:59Z'))).toBe('2025-01-01');
    expect(toRaceDate(new Date('2025-01-01T15:00:00Z'))).toBe('2025-01-02');
  });

  it('takes the day of a calendar day as it is', () => {
    expect(toRaceDate({ year: 2025, month: 1, day: 1 })).toBe('2025-01-01');
  });

  it.each([
    '',
    'someday',
    '2025-13-01',
    '2025-02-30',
    '2025-01/01',
    '2025-01-01T00:00:00Z',
    '250101',
    'toString',
  ])('refuses the string %j', (input) => {
    expect(() => toRaceDate(input)).toThrow(RangeError);
  });

  it('refuses a day that does not exist', () => {
    expect(() => toRaceDate(new Date('nonsense'))).toThrow(RangeError);
    expect(() => toRaceDate({ year: 2025, month: 2, day: 29 })).toThrow(RangeError);
    expect(() => toRaceDate({ year: 2025, month: 1, day: Number.NaN })).toThrow(RangeError);
  });

  it('knows what day it is in Japan', () => {
    expect(japaneseDay()).toBe('2026-12-29');
  });
});
