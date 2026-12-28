/**
 * The numbers this library gives to the wordings boatrace.jp prints. They are
 * the same numbers as in the PHP version.
 */

export const GRADES = [
  { number: 1, name: 'SG' },
  { number: 2, name: 'G1' },
  { number: 3, name: 'G2' },
  { number: 4, name: 'G3' },
  { number: 5, name: 'IPPAN' },
  { number: 6, name: 'PG1' },
] as const;

export const STADIUMS = [
  { number: 1, name: '桐生' },
  { number: 2, name: '戸田' },
  { number: 3, name: '江戸川' },
  { number: 4, name: '平和島' },
  { number: 5, name: '多摩川' },
  { number: 6, name: '浜名湖' },
  { number: 7, name: '蒲郡' },
  { number: 8, name: '常滑' },
  { number: 9, name: '津' },
  { number: 10, name: '三国' },
  { number: 11, name: 'びわこ' },
  { number: 12, name: '住之江' },
  { number: 13, name: '尼崎' },
  { number: 14, name: '鳴門' },
  { number: 15, name: '丸亀' },
  { number: 16, name: '児島' },
  { number: 17, name: '宮島' },
  { number: 18, name: '徳山' },
  { number: 19, name: '下関' },
  { number: 20, name: '若松' },
  { number: 21, name: '芦屋' },
  { number: 22, name: '福岡' },
  { number: 23, name: '唐津' },
  { number: 24, name: '大村' },
] as const;

export const RANKS = [
  { number: 1, name: 'A1級', shortName: 'A1' },
  { number: 2, name: 'A2級', shortName: 'A2' },
  { number: 3, name: 'B1級', shortName: 'B1' },
  { number: 4, name: 'B2級', shortName: 'B2' },
] as const;

export const PREFECTURES = [
  { number: 1, name: '北海道', shortName: '北海道' },
  { number: 2, name: '青森県', shortName: '青森' },
  { number: 3, name: '岩手県', shortName: '岩手' },
  { number: 4, name: '宮城県', shortName: '宮城' },
  { number: 5, name: '秋田県', shortName: '秋田' },
  { number: 6, name: '山形県', shortName: '山形' },
  { number: 7, name: '福島県', shortName: '福島' },
  { number: 8, name: '茨城県', shortName: '茨城' },
  { number: 9, name: '栃木県', shortName: '栃木' },
  { number: 10, name: '群馬県', shortName: '群馬' },
  { number: 11, name: '埼玉県', shortName: '埼玉' },
  { number: 12, name: '千葉県', shortName: '千葉' },
  { number: 13, name: '東京都', shortName: '東京' },
  { number: 14, name: '神奈川県', shortName: '神奈川' },
  { number: 15, name: '新潟県', shortName: '新潟' },
  { number: 16, name: '富山県', shortName: '富山' },
  { number: 17, name: '石川県', shortName: '石川' },
  { number: 18, name: '福井県', shortName: '福井' },
  { number: 19, name: '山梨県', shortName: '山梨' },
  { number: 20, name: '長野県', shortName: '長野' },
  { number: 21, name: '岐阜県', shortName: '岐阜' },
  { number: 22, name: '静岡県', shortName: '静岡' },
  { number: 23, name: '愛知県', shortName: '愛知' },
  { number: 24, name: '三重県', shortName: '三重' },
  { number: 25, name: '滋賀県', shortName: '滋賀' },
  { number: 26, name: '京都府', shortName: '京都' },
  { number: 27, name: '大阪府', shortName: '大阪' },
  { number: 28, name: '兵庫県', shortName: '兵庫' },
  { number: 29, name: '奈良県', shortName: '奈良' },
  { number: 30, name: '和歌山県', shortName: '和歌山' },
  { number: 31, name: '鳥取県', shortName: '鳥取' },
  { number: 32, name: '島根県', shortName: '島根' },
  { number: 33, name: '岡山県', shortName: '岡山' },
  { number: 34, name: '広島県', shortName: '広島' },
  { number: 35, name: '山口県', shortName: '山口' },
  { number: 36, name: '徳島県', shortName: '徳島' },
  { number: 37, name: '香川県', shortName: '香川' },
  { number: 38, name: '愛媛県', shortName: '愛媛' },
  { number: 39, name: '高知県', shortName: '高知' },
  { number: 40, name: '福岡県', shortName: '福岡' },
  { number: 41, name: '佐賀県', shortName: '佐賀' },
  { number: 42, name: '長崎県', shortName: '長崎' },
  { number: 43, name: '熊本県', shortName: '熊本' },
  { number: 44, name: '大分県', shortName: '大分' },
  { number: 45, name: '宮崎県', shortName: '宮崎' },
  { number: 46, name: '鹿児島県', shortName: '鹿児島' },
  { number: 47, name: '沖縄県', shortName: '沖縄' },
] as const;

export const WEATHERS = [
  { number: 1, name: '晴', shortName: '晴' },
  { number: 2, name: '曇り', shortName: '曇' },
  { number: 3, name: '雨', shortName: '雨' },
  { number: 4, name: '雪', shortName: '雪' },
  { number: 5, name: '霧', shortName: '霧' },
  { number: 6, name: '台風', shortName: '台' },
  { number: 99, name: 'その他', shortName: '他' },
] as const;

export const WIND_DIRECTIONS = [
  { number: 1, name: '北' },
  { number: 2, name: '北北東' },
  { number: 3, name: '北東' },
  { number: 4, name: '東北東' },
  { number: 5, name: '東' },
  { number: 6, name: '東南東' },
  { number: 7, name: '南東' },
  { number: 8, name: '南南東' },
  { number: 9, name: '南' },
  { number: 10, name: '南南西' },
  { number: 11, name: '南西' },
  { number: 12, name: '西南西' },
  { number: 13, name: '西' },
  { number: 14, name: '西北西' },
  { number: 15, name: '北西' },
  { number: 16, name: '北北西' },
  { number: 17, name: '無風' },
] as const;

/**
 * The parts exchange column of the preview page. The table prints the short
 * name, and the legend on the same page maps it to the full name. The numbers
 * follow the order of that legend.
 */
export const PARTS = [
  { number: 1, name: 'ピストン', shortName: 'ピストン' },
  { number: 2, name: 'ピストンリング', shortName: 'リング' },
  { number: 3, name: '電気一式', shortName: '電気' },
  { number: 4, name: 'キャブレター', shortName: 'キャブ' },
  { number: 5, name: 'シリンダ', shortName: 'シリンダ' },
  { number: 6, name: 'クランクシャフト', shortName: 'シャフト' },
  { number: 7, name: 'ギヤケース', shortName: 'ギヤ' },
  { number: 8, name: 'キャリアボデー', shortName: 'キャリボ' },
] as const;

export const TECHNIQUES = [
  { number: 1, name: '逃げ' },
  { number: 2, name: '差し' },
  { number: 3, name: 'まくり' },
  { number: 4, name: 'まくり差し' },
  { number: 5, name: '抜き' },
  { number: 6, name: '恵まれ' },
] as const;

export const PLACES = [
  { number: 1, name: '1着', shortName: '1' },
  { number: 2, name: '2着', shortName: '2' },
  { number: 3, name: '3着', shortName: '3' },
  { number: 4, name: '4着', shortName: '4' },
  { number: 5, name: '5着', shortName: '5' },
  { number: 6, name: '6着', shortName: '6' },
  { number: 7, name: '妨害失格', shortName: '妨' },
  { number: 8, name: 'エンスト失格', shortName: 'エ' },
  { number: 9, name: '転覆失格', shortName: '転' },
  { number: 10, name: '落水失格', shortName: '落' },
  { number: 11, name: '沈没失格', shortName: '沈' },
  { number: 12, name: '不完走失格', shortName: '不' },
  { number: 13, name: '失格', shortName: '失' },
  { number: 14, name: 'フライング欠場', shortName: 'F' },
  { number: 15, name: '出遅れ欠場', shortName: 'L' },
  { number: 16, name: '欠場', shortName: '欠' },
  { number: 99, name: '_', shortName: '_' },
] as const;

export type GradeNumber = (typeof GRADES)[number]['number'];
export type StadiumNumber = (typeof STADIUMS)[number]['number'];
export type RankNumber = (typeof RANKS)[number]['number'];
export type PrefectureNumber = (typeof PREFECTURES)[number]['number'];
export type WeatherNumber = (typeof WEATHERS)[number]['number'];
export type PartNumber = (typeof PARTS)[number]['number'];
export type TechniqueNumber = (typeof TECHNIQUES)[number]['number'];
export type PlaceNumber = (typeof PLACES)[number]['number'];

/** The number behind a wording, or null for a wording the table does not know. */
export function numberByName<Entry extends { readonly number: number; readonly name: string }>(
  entries: readonly Entry[],
  name: string | null,
): Entry['number'] | null {
  return entries.find((entry) => entry.name === name)?.number ?? null;
}

/** The number behind an abbreviation, or null for one the table does not know. */
export function numberByShortName<
  Entry extends { readonly number: number; readonly shortName: string },
>(entries: readonly Entry[], shortName: string | null): Entry['number'] | null {
  return entries.find((entry) => entry.shortName === shortName)?.number ?? null;
}
