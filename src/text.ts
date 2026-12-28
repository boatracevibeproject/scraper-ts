const HALF_WIDTH_KATAKANA = /[\uFF61-\uFF9F]+/g;

/** Every full-width ASCII character but the quotation marks, the backslash and the tilde. */
const FULL_WIDTH_ASCII = /[\uFF01\uFF03-\uFF06\uFF08-\uFF3B\uFF3D-\uFF5D]/g;

/** Where NFKC composes or leaves a sound mark differently from `mb_convert_kana()`. */
const SOUND_MARKS: ReadonlyMap<string, string> = new Map([
  ['\u3099', '\u309B'],
  ['\u309A', '\u309C'],
  ['\u30F7', '\u30EF\u309B'],
  ['\u30FA', '\u30F2\u309B'],
]);

/**
 * Brings the widths boatrace.jp mixes to one form: half-width katakana becomes
 * full-width, while full-width letters, digits, most symbols and spaces, and
 * the minus sign, become ASCII. The result is the same as that of
 * `mb_convert_kana($value, 'KVas')`, which the PHP version uses.
 */
export function normalizeWidth(value: string): string {
  return value
    .replace(HALF_WIDTH_KATAKANA, (kana) =>
      kana
        .normalize('NFKC')
        .replace(/[\u3099\u309A\u30F7\u30FA]/g, (char) => SOUND_MARKS.get(char) ?? char),
    )
    .replace(FULL_WIDTH_ASCII, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .replaceAll('\u2212', '-')
    .replaceAll('\u3000', ' ');
}

/**
 * Reads the number at the start of the value, so that a unit behind it
 * (`52.5kg`) does no harm. A value that does not start with a number, such as
 * the dash or the wording a cell prints in place of one, is reported as
 * missing: a zero would pass for a real value.
 */
export function toFloat(value: string | null): number | null {
  if (value === null) {
    return null;
  }

  // parseFloat() alone would also read `Infinity`.
  return /^\s*[+-]?\.?\d/.test(value) ? Number.parseFloat(value) : null;
}

/** See {@link toFloat} for what is reported as missing. */
export function toInt(value: string | null): number | null {
  const number = toFloat(value);

  // Adding zero turns the -0 that `-0.5` leaves into a plain one.
  return number === null ? null : Math.trunc(number) + 0;
}

/**
 * Reads a value that has to be a number from end to end.
 */
export function toExactNumber(value: string | null): number | null {
  if (value === null) {
    return null;
  }

  return /^\s*[+-]?(?:\d+\.?\d*|\.\d+)\s*$/.test(value) ? Number.parseFloat(value) : null;
}
