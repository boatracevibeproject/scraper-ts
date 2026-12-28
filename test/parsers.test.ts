import { describe, expect, it } from 'vitest';
import * as codes from '../src/codes.js';
import { parseOdds, parseOddsRange } from '../src/pages/odds.js';
import { parsePart, parseWeatherAsOf } from '../src/pages/preview.js';
import { parseStartRecord, parseSubtitleAndDistance } from '../src/pages/program.js';
import { parseRacerName } from '../src/pages/racer-name.js';
import { parseStartTiming } from '../src/pages/start-timing.js';

describe('parseStartTiming', () => {
  it.each([
    ['.15', '.15', 0.15],
    ['0.15', '0.15', 0.15],
    ['F.01', 'F.01', -0.01],
    ['L', 'L', null],
    ['.08 逃げ', '.08', 0.08],
    ['.14\u00a0\u00a0 ', '.14', 0.14],
    ['-', '-', null],
    [null, null, null],
  ])('reads %j', (value, source, seconds) => {
    expect(parseStartTiming(value)).toEqual({ start_timing_source: source, start_timing: seconds });
  });
});

describe('parseWeatherAsOf', () => {
  it.each([
    // Frozen at the race before.
    ['水面気象情報 11R時点', '11R時点', 11, null],
    ['水面気象情報3R時点', '3R時点', 3, null],
    // A live reading, as on the page of race 1.
    ['水面気象情報 18:04現在', '18:04現在', null, '18:04'],
    // An unknown wording must not pass for a settled reading.
    ['水面気象情報 計測中', '計測中', null, null],
    ['水面気象情報', null, null, null],
    [null, null, null, null],
  ])('reads %j', (heading, source, raceNumber, time) => {
    expect(parseWeatherAsOf(heading)).toEqual({
      weather_as_of_source: source,
      weather_as_of_race_number: raceNumber,
      weather_as_of_time: time,
    });
  });
});

describe('parsePart', () => {
  it.each([
    ['ピストン×2', 'ピストン', 1, 2],
    ['シリンダ', 'シリンダ', 5, null],
    ['未知部品×3', '未知部品', null, 3],
  ])('reads %s', (value, source, number, quantity) => {
    expect(parsePart(value)).toEqual({
      part_number_source: source,
      part_number: number,
      quantity,
    });
  });
});

describe('parseSubtitleAndDistance', () => {
  it.each([
    ['予選 1800m', '予選', '1800m', 1800],
    ['一般 進入 固定 1200m', '一般 進入 固定', '1200m', 1200],
    ['ドリーム戦 第2', 'ドリーム戦 第2', null, null],
    ['1800m', null, '1800m', 1800],
    [null, null, null, null],
  ])('reads %j', (value, subtitle, source, distance) => {
    expect(parseSubtitleAndDistance(value)).toEqual({
      subtitle,
      distance_source: source,
      distance,
    });
  });
});

describe('parseStartRecord', () => {
  it('keeps a printed zero apart from a dash', () => {
    expect(parseStartRecord('F0 L0 -')).toEqual({
      flying_count_source: 'F0',
      flying_count: 0,
      late_count_source: 'L0',
      late_count: 0,
      average_start_timing: null,
    });
  });
});

describe('parseRacerName', () => {
  it.each([
    ['田中 太郎', '田中 太郎'],
    ['マイケル田代', 'マイケル 田代'],
    ['未知野太郎', '未知野太郎'],
    [null, null],
  ])('reads %j', (value, name) => {
    expect(parseRacerName(value)).toBe(name);
  });
});

describe('odds', () => {
  it('reads numbers, and reports a wording as missing', () => {
    expect(parseOdds('12.3')).toBe(12.3);
    expect(parseOdds('欠場')).toBeNull();
  });

  it.each([
    ['1.2-3.4', 1.2, 3.4],
    ['欠場-欠場', null, null],
    ['1.2-欠場', null, null],
    ['1.2', null, null],
    [null, null, null],
  ])('reads the range %j', (value, lower, upper) => {
    expect(parseOddsRange(value)).toEqual({ lower_limit: lower, upper_limit: upper });
  });
});

describe('code tables', () => {
  it.each(Object.entries(codes).filter(([, table]) => Array.isArray(table)))(
    '%s never uses a number or a wording twice',
    (_, table) => {
      const entries = table as readonly { number: number; name: string; shortName?: string }[];

      for (const values of [
        entries.map((entry) => entry.number),
        entries.map((entry) => entry.name),
        entries.map((entry) => entry.shortName ?? entry.name),
      ]) {
        expect(new Set<string | number>(values).size).toBe(values.length);
      }
    },
  );
});
