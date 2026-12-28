/**
 * Names boatrace.jp prints without the space between family and given name.
 * One that is not listed keeps its printed form.
 */
const UNSPACED_NAMES: ReadonlyMap<string, string> = new Map([
  ['小神野紀代子', '小神野 紀代子'],
  ['堀之内紀代子', '堀之内 紀代子'],
  ['大久保信一郎', '大久保 信一郎'],
  ['マイケル田代', 'マイケル 田代'],
  ['安河内鈴之介', '安河内 鈴之介'],
]);

export function parseRacerName(value: string | null): string | null {
  if (value === null) {
    return null;
  }

  const match = /([\p{L}\p{M}\p{N}]+)\s+([\p{L}\p{M}\p{N}]+)/u.exec(value);

  return match === null ? (UNSPACED_NAMES.get(value) ?? value) : `${match[1]} ${match[2]}`;
}
