import { describe, expect, it } from 'vitest';
import { normalizeWidth, toExactNumber, toFloat, toInt } from '../src/text.js';

describe('normalizeWidth', () => {
  // The right-hand sides are what mb_convert_kana($value, 'KVas') gives in PHP.
  it.each([
    ['ﾏｲｹﾙ', 'マイケル'],
    ['ﾊﾟﾋﾟﾌﾞｳﾞ', 'パピブヴ'],
    ['ｱﾞ ﾜﾞ ｦﾞ ﾟ', 'ア゛ ワ゛ ヲ゛ ゜'],
    ['Ａ１　１２Ｒ（予選）', 'A1 12R(予選)'],
    ['−０．５', '-0.5'],
    ['＂＇＼～', '＂＇＼～'],
    ['ヷヺ', 'ヷヺ'],
  ])('turns %s into %s', (value, normalized) => {
    expect(normalizeWidth(value)).toBe(normalized);
  });
});

describe('toInt and toFloat', () => {
  it.each([
    ['1800m', 1800, 1800],
    ['52.5kg', 52, 52.5],
    ['-0.5', 0, -0.5],
    ['.15', 0, 0.15],
    [' 3', 3, 3],
    ['0.00', 0, 0],
  ])('read the number in front of a unit in %j', (value, int, float) => {
    expect(toInt(value)).toBe(int);
    expect(toFloat(value)).toBe(float);
  });

  it.each(['-', '', '欠場', '--.-', 'kg', 'Infinity', null])('report %j as missing', (value) => {
    expect(toInt(value)).toBeNull();
    expect(toFloat(value)).toBeNull();
  });
});

describe('toExactNumber', () => {
  it('reads a number from end to end only', () => {
    expect(toExactNumber(' 12.3 ')).toBe(12.3);
    expect(toExactNumber('1550')).toBe(1550);
  });

  it.each(['12.3倍', '欠場', '1.2-3.4', '0x10', '', null])('reports %j as missing', (value) => {
    expect(toExactNumber(value)).toBeNull();
  });
});
