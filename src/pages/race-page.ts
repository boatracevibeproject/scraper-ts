import type { Race } from '../archive/page-key.js';
import type { PageDocument } from '../page-document.js';
import { toInt } from '../text.js';

export const BOAT_NUMBERS = [1, 2, 3, 4, 5, 6] as const;

export type BoatNumber = (typeof BOAT_NUMBERS)[number];

/** What every response about a race starts with. */
export interface RaceIdentity {
  /** `YYYY-MM-DD` */
  date: string;
  stadium_number: number;
  race_number: number;
}

export function raceIdentity({ date, stadiumNumber, raceNumber }: Race): RaceIdentity {
  return { date, stadium_number: stadiumNumber, race_number: raceNumber };
}

/**
 * The n-th block of the page. Some pages carry one more list as the third
 * block, which moves every block behind it down by one, so blocks are counted
 * as on a page without it.
 */
export function blockPath(page: PageDocument, block: number): string {
  return `div[2]/div[${page.has('div[2]/div[3]/ul/li') ? block + 1 : block}]`;
}

/** Builds an entry for each of the six boats, whether or not the page prints it. */
export function forEachBoat<T>(build: (boat: BoatNumber) => T): Record<BoatNumber, T> {
  return { 1: build(1), 2: build(2), 3: build(3), 4: build(4), 5: build(5), 6: build(6) };
}

/**
 * Reads the six rows of a table and files each under the boat its number cell
 * names. A row without a number is taken to be the boat of the same position; a
 * row whose number is not one of a boat is left out. When two rows name the
 * same boat, the first one counts.
 */
export function readBoatRows<T>(
  page: PageDocument,
  numberPath: (position: BoatNumber) => string,
  readRow: (position: BoatNumber, isNumbered: boolean) => T,
): Map<BoatNumber, T> {
  const rows = new Map<BoatNumber, T>();

  for (const position of BOAT_NUMBERS) {
    const printed = page.text(numberPath(position));
    const boat = printed === null ? position : toBoatNumber(printed);

    if (boat !== null && !rows.has(boat)) {
      rows.set(boat, readRow(position, printed !== null));
    }
  }

  return rows;
}

export function toBoatNumber(value: string | null): BoatNumber | null {
  const number = toInt(value);

  return BOAT_NUMBERS.find((boat) => boat === number) ?? null;
}
