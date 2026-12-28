import type { Race } from '../archive/page-key.js';
import type { PageDocument } from '../page-document.js';
import { toExactNumber } from '../text.js';
import {
  BOAT_NUMBERS,
  type BoatNumber,
  blockPath,
  forEachBoat,
  type RaceIdentity,
  raceIdentity,
} from './race-page.js';

/** Null for odds that are not published or not a number, such as those of a withdrawn boat. */
export type OddsValue = number | null;

export interface OddsRange {
  lower_limit: OddsValue;
  upper_limit: OddsValue;
}

/** `[first][second]`; for unordered bet types the smaller number comes first. */
export type PairTable<T> = Record<number, Record<number, T>>;

/** `[first][second][third]`; for unordered bet types in ascending order. */
export type TripleTable<T> = Record<number, Record<number, Record<number, T>>>;

/** 単勝・複勝 */
export interface WinAndPlaceOdds extends RaceIdentity {
  win: Record<BoatNumber, OddsValue>;
  place: Record<BoatNumber, OddsRange>;
}

/** 2連単・2連複 */
export interface ExactaAndQuinellaOdds extends RaceIdentity {
  exacta: PairTable<OddsValue>;
  quinella: PairTable<OddsValue>;
}

/** 拡連複 */
export interface QuinellaPlaceOdds extends RaceIdentity {
  quinella_place: PairTable<OddsRange>;
}

/** 3連単 */
export interface TrifectaOdds extends RaceIdentity {
  trifecta: TripleTable<OddsValue>;
}

/** 3連複 */
export interface TrioOdds extends RaceIdentity {
  trio: TripleTable<OddsValue>;
}

export interface PairOdds extends ExactaAndQuinellaOdds, QuinellaPlaceOdds {}

export interface TripleOdds extends TrifectaOdds, TrioOdds {}

export interface Odds extends TripleOdds, PairOdds, WinAndPlaceOdds {}

export function parseWinAndPlaceOdds(page: PageDocument, race: Race): WinAndPlaceOdds {
  const block = blockPath(page, 6);

  return {
    ...raceIdentity(race),
    win: forEachBoat((boat) =>
      parseOdds(page.text(`${block}/div[1]/div[2]/table/tbody[${boat}]/tr/td[3]`)),
    ),
    place: forEachBoat((boat) =>
      parseOddsRange(page.text(`${block}/div[2]/div[2]/table/tbody[${boat}]/tr/td[3]`)),
    ),
  };
}

export function parseExactaAndQuinellaOdds(page: PageDocument, race: Race): ExactaAndQuinellaOdds {
  const exactaCell = cellReader(page, blockPath(page, 7));
  const quinellaCell = cellReader(page, blockPath(page, 9));

  const exacta: PairTable<OddsValue> = {};
  for (const first of BOAT_NUMBERS) {
    const seconds = BOAT_NUMBERS.filter((boat) => boat !== first);

    exacta[first] = Object.fromEntries(
      seconds.map((second, index) => [second, parseOdds(exactaCell(index + 1, first * 2))]),
    );
  }

  return {
    ...raceIdentity(race),
    exacta,
    quinella: readUnorderedPairs((row, column) => parseOdds(quinellaCell(row, column))),
  };
}

export function parseQuinellaPlaceOdds(page: PageDocument, race: Race): QuinellaPlaceOdds {
  const cell = cellReader(page, blockPath(page, 7));

  return {
    ...raceIdentity(race),
    quinella_place: readUnorderedPairs((row, column) => parseOddsRange(cell(row, column))),
  };
}

/**
 * The table has a group of columns for each first boat. Within it the rows run
 * through the second boats, and for each of them through the third ones. The
 * second boat is printed once, in a cell that spans its rows, so only the first
 * row of each second boat has three cells to a group and the others have two.
 */
export function parseTrifectaOdds(page: PageDocument, race: Race): TrifectaOdds {
  const cell = cellReader(page, blockPath(page, 7));
  const trifecta: TripleTable<OddsValue> = {};

  for (const first of BOAT_NUMBERS) {
    const seconds: PairTable<OddsValue> = {};
    let row = 0;

    for (const second of BOAT_NUMBERS.filter((boat) => boat !== first)) {
      const thirds = BOAT_NUMBERS.filter((boat) => boat !== first && boat !== second);

      seconds[second] = Object.fromEntries(
        thirds.map((third, index) => {
          row++;

          return [third, parseOdds(cell(row, first * (index === 0 ? 3 : 2)))];
        }),
      );
    }

    trifecta[first] = seconds;
  }

  return { ...raceIdentity(race), trifecta };
}

/**
 * Laid out like the trifecta, but with one row for each pair of second and
 * third boat that all the groups share. The groups end where the second boat
 * reaches the first one.
 */
export function parseTrioOdds(page: PageDocument, race: Race): TrioOdds {
  const cell = cellReader(page, blockPath(page, 7));
  const trio: TripleTable<OddsValue> = {};
  let row = 0;

  for (const second of BOAT_NUMBERS) {
    for (const third of BOAT_NUMBERS.filter((boat) => second > 1 && boat > second)) {
      row++;

      for (const first of BOAT_NUMBERS.filter((boat) => boat < second)) {
        const odds = parseOdds(cell(row, first * (third === second + 1 ? 3 : 2)));

        trio[first] ??= {};
        trio[first][second] ??= {};
        trio[first][second][third] = odds;
      }
    }
  }

  return { ...raceIdentity(race), trio };
}

function cellReader(
  page: PageDocument,
  block: string,
): (row: number, column: number) => string | null {
  return (row, column) => page.text(`${block}/table/tbody/tr[${row}]/td[${column}]`);
}

/** A row for each second boat from 2 on, and two columns for each first boat. */
function readUnorderedPairs<T>(read: (row: number, column: number) => T): PairTable<T> {
  const table: PairTable<T> = {};

  for (const first of BOAT_NUMBERS.slice(0, -1)) {
    const seconds = BOAT_NUMBERS.filter((boat) => boat > first);

    table[first] = Object.fromEntries(
      seconds.map((second) => [second, read(second - 1, first * 2)]),
    );
  }

  return table;
}

/** A wording in place of the odds is not odds of zero, so it is reported as missing. */
export function parseOdds(value: string | null): OddsValue {
  return toExactNumber(value);
}

/** `1.2-3.4` */
export function parseOddsRange(value: string | null): OddsRange {
  const limits = value?.split('-').map(toExactNumber) ?? [];
  const [lower = null, upper = null] = limits;

  return limits.length === 2 && lower !== null && upper !== null
    ? { lower_limit: lower, upper_limit: upper }
    : { lower_limit: null, upper_limit: null };
}
