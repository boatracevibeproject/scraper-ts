import type { Race } from '../archive/page-key.js';
import {
  GRADES,
  type GradeNumber,
  numberByName,
  numberByShortName,
  PREFECTURES,
  type PrefectureNumber,
  RANKS,
  type RankNumber,
} from '../codes.js';
import type { PageDocument } from '../page-document.js';
import { toFloat, toInt } from '../text.js';
import {
  type BoatNumber,
  blockPath,
  forEachBoat,
  type RaceIdentity,
  raceIdentity,
  readBoatRows,
} from './race-page.js';
import { parseRacerName } from './racer-name.js';

/** 出走表 */
export interface Program extends RaceIdentity {
  /** `YYYY-MM-DD HH:MM:SS` in Japanese time. */
  closed_at: string | null;
  grade_number_source: string | null;
  grade_number: GradeNumber | null;
  title: string | null;
  subtitle: string | null;
  distance_source: string | null;
  /** In metres. */
  distance: number | null;
  day_number_source: string | null;
  /** 1 for the first day of the meeting. */
  day_number: number | null;
  /** All six boats, whether or not the page prints them. */
  racers: Record<BoatNumber, ProgramRacer>;
}

export interface ProgramRacer {
  entry_number: BoatNumber;
  name: string | null;
  number: number | null;
  rank_number_source: string | null;
  rank_number: RankNumber | null;
  branch_number_source: string | null;
  branch_number: PrefectureNumber | null;
  birthplace_number_source: string | null;
  birthplace_number: PrefectureNumber | null;
  age_source: string | null;
  age: number | null;
  weight_source: string | null;
  /** In kilograms. */
  weight: number | null;
  flying_count_source: string | null;
  flying_count: number | null;
  late_count_source: string | null;
  late_count: number | null;
  /** In seconds. */
  average_start_timing: number | null;
  national_win_rate: number | null;
  national_top_2_percent: number | null;
  national_top_3_percent: number | null;
  local_win_rate: number | null;
  local_top_2_percent: number | null;
  local_top_3_percent: number | null;
  motor_number: number | null;
  motor_top_2_percent: number | null;
  motor_top_3_percent: number | null;
  boat_number: number | null;
  boat_top_2_percent: number | null;
  boat_top_3_percent: number | null;
}

/** The grades by the class name of the title block. */
const GRADE_NAMES: ReadonlyMap<string, string> = new Map([
  ['SGA', 'SG'],
  ['SGB', 'SG'],
  ['G1A', 'PG1'],
  ['G1B', 'G1'],
  ['G2A', 'G2'],
  ['G2B', 'G2'],
  ['G3A', 'G3'],
  ['G3B', 'G3'],
  ['IPPAN', 'IPPAN'],
]);

/** A meeting is never longer than this many days. */
const MAX_DAYS = 14;

export function parseProgram(page: PageDocument, race: Race): Program {
  const closingTime = page.text(`div[2]/div[2]/table/tbody/tr[1]/td[${race.raceNumber + 1}]`);
  const heading = page.text(`${blockPath(page, 3)}/h3`);

  return {
    ...raceIdentity(race),
    closed_at: parseClosedAt(race.date, closingTime),
    ...parseGrade(page.className('div[1]/div/div[2]')),
    title: page.text('div[1]/div/div[2]/h2'),
    ...parseSubtitleAndDistance(heading),
    ...parseDay(page),
    racers: parseRacers(page),
  };
}

function parseClosedAt(date: string, value: string | null): string | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value ?? '');

  return match === null ? null : `${date} ${match[1]?.padStart(2, '0')}:${match[2]}:00`;
}

function parseGrade(
  className: string | null,
): Pick<Program, 'grade_number_source' | 'grade_number'> {
  const source = /is-([a-zA-Z0-9]+)/.exec(className ?? '')?.[1] ?? null;
  const name = GRADE_NAMES.get(source?.toUpperCase() ?? '') ?? null;

  return { grade_number_source: source, grade_number: numberByName(GRADES, name) };
}

/**
 * `予選 1800m`: the distance closes the heading, and everything in front of it
 * is the subtitle, which may hold spaces of its own.
 */
export function parseSubtitleAndDistance(
  value: string | null,
): Pick<Program, 'subtitle' | 'distance_source' | 'distance'> {
  const match = /^(?:(.+)\s)?(\d+m)$/.exec(value ?? '');
  const distance = match?.[2] ?? null;

  return {
    subtitle: match === null ? value : (match[1]?.trim() ?? null),
    distance_source: distance,
    distance: toInt(distance),
  };
}

/**
 * The tabs of the meeting's days, of which the one being shown is not a link.
 * Its last day is printed as such, so it is counted from the day before it.
 */
function parseDay(page: PageDocument): Pick<Program, 'day_number_source' | 'day_number'> {
  for (let tab = 1; tab <= MAX_DAYS; tab++) {
    const label = page.text(`div[2]/div[1]/ul/li[${tab}]/span/span`);

    if (label !== null) {
      return {
        day_number_source: label,
        day_number: label === '最終日' ? parseLastDay(page, tab) : parseDayLabel(label),
      };
    }
  }

  return { day_number_source: null, day_number: null };
}

function parseLastDay(page: PageDocument, lastTab: number): number | null {
  for (let tab = lastTab - 1; tab >= 1; tab--) {
    const day = parseDayNumber(page.text(`div[2]/div[1]/ul/li[${tab}]/a/span`));

    if (day !== null) {
      return day + 1;
    }
  }

  return null;
}

function parseDayLabel(label: string): number | null {
  return label === '初日' ? 1 : parseDayNumber(label);
}

function parseDayNumber(label: string | null): number | null {
  return toInt(/\d+/.exec(label ?? '')?.[0] ?? null);
}

function parseRacers(page: PageDocument): Program['racers'] {
  const table = `${blockPath(page, 5)}/table`;

  const racers = readBoatRows(
    page,
    (position) => `${table}/tbody[${position}]/tr[1]/td[1]`,
    (position) => {
      const cell = (path: string) => page.text(`${table}/tbody[${position}]/tr[1]/${path}`);

      return parseRacer(cell);
    },
  );

  return forEachBoat((boat) => ({
    entry_number: boat,
    ...(racers.get(boat) ?? parseRacer(() => null)),
  }));
}

function parseRacer(cell: (path: string) => string | null): Omit<ProgramRacer, 'entry_number'> {
  const [nationalWinRate, nationalTop2, nationalTop3] = split(cell('td[5]'), ' ').map(toFloat);
  const [localWinRate, localTop2, localTop3] = split(cell('td[6]'), ' ').map(toFloat);
  const [motorNumber = null, motorTop2 = null, motorTop3 = null] = split(cell('td[7]'), ' ');
  const [boatNumber = null, boatTop2 = null, boatTop3 = null] = split(cell('td[8]'), ' ');

  return {
    name: parseRacerName(cell('td[3]/div[2]/a')),
    ...parseNumberAndRank(cell('td[3]/div[1]')),
    ...parseOriginAndBody(cell('td[3]/div[3]')),
    ...parseStartRecord(cell('td[4]')),
    national_win_rate: nationalWinRate ?? null,
    national_top_2_percent: nationalTop2 ?? null,
    national_top_3_percent: nationalTop3 ?? null,
    local_win_rate: localWinRate ?? null,
    local_top_2_percent: localTop2 ?? null,
    local_top_3_percent: localTop3 ?? null,
    motor_number: toInt(motorNumber),
    motor_top_2_percent: toFloat(motorTop2),
    motor_top_3_percent: toFloat(motorTop3),
    boat_number: toInt(boatNumber),
    boat_top_2_percent: toFloat(boatTop2),
    boat_top_3_percent: toFloat(boatTop3),
  };
}

/** `3833 / B1` */
function parseNumberAndRank(
  value: string | null,
): Pick<ProgramRacer, 'number' | 'rank_number_source' | 'rank_number'> {
  const [number, rank] = firstAndLast(value, '/');

  return {
    number: toInt(number),
    rank_number_source: rank,
    rank_number: numberByShortName(RANKS, rank),
  };
}

/** `福岡/福岡 45歳/52.0kg` */
function parseOriginAndBody(
  value: string | null,
): Pick<
  ProgramRacer,
  | 'branch_number_source'
  | 'branch_number'
  | 'birthplace_number_source'
  | 'birthplace_number'
  | 'age_source'
  | 'age'
  | 'weight_source'
  | 'weight'
> {
  const [origin, body] = firstAndLast(value, ' ');
  // With one of the two missing there is no telling which one is left.
  const [branch, birthplace] = firstAndLast(body === null ? null : origin, '/');
  const [age, weight] = firstAndLast(body, '/');

  return {
    branch_number_source: branch,
    branch_number: numberByShortName(PREFECTURES, branch),
    birthplace_number_source: birthplace,
    birthplace_number: numberByShortName(PREFECTURES, birthplace),
    age_source: age,
    age: toInt(age),
    weight_source: weight,
    weight: toFloat(weight),
  };
}

/** `F0 L0 0.18` */
export function parseStartRecord(
  value: string | null,
): Pick<
  ProgramRacer,
  | 'flying_count_source'
  | 'flying_count'
  | 'late_count_source'
  | 'late_count'
  | 'average_start_timing'
> {
  const [flying = null, late = null, timing = null] = split(value, ' ');

  return {
    flying_count_source: flying,
    flying_count: toInt(flying?.replace(/^F+/, '') ?? null),
    late_count_source: late,
    late_count: toInt(late?.replace(/^L+/, '') ?? null),
    average_start_timing: toFloat(timing),
  };
}

function split(value: string | null, separator: string): string[] {
  return value === null ? [] : value.split(separator).map((part) => part.trim());
}

/** A value without the separator has a first part only. */
function firstAndLast(value: string | null, separator: string): [string | null, string | null] {
  const [first = null, ...rest] = split(value, separator);

  return [first, rest.at(-1) ?? null];
}
