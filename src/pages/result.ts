import type { Race } from '../archive/page-key.js';
import {
  numberByName,
  numberByShortName,
  PLACES,
  type PlaceNumber,
  TECHNIQUES,
  type TechniqueNumber,
} from '../codes.js';
import type { PageDocument } from '../page-document.js';
import { toExactNumber, toInt } from '../text.js';
import {
  type BoatNumber,
  blockPath,
  forEachBoat,
  type RaceIdentity,
  raceIdentity,
  readBoatRows,
  toBoatNumber,
} from './race-page.js';
import { parseRacerName } from './racer-name.js';
import { parseStartTiming, type StartTiming } from './start-timing.js';
import { parseWaterConditions, type WaterConditions } from './water-conditions.js';

/** 結果 */
export interface Result extends RaceIdentity, WaterConditions {
  technique_number_source: string | null;
  technique_number: TechniqueNumber | null;
  remarks: string | null;
  /** All six boats, whether or not the page prints them. */
  racers: Record<BoatNumber, ResultRacer>;
  /** Every bet type is always present, with an empty list when nothing is published for it. */
  payouts: Payouts;
  /** The boats whose stakes are returned. */
  refunds: BoatNumber[];
}

export interface ResultRacer extends Start, Finish {
  entry_number: BoatNumber;
}

interface Start extends StartTiming {
  course_number: BoatNumber | null;
}

interface Finish {
  place_number_source: string | null;
  place_number: PlaceNumber | null;
  number_source: string | null;
  number: number | null;
  name: string | null;
}

export interface Payouts {
  trifecta: Payout[];
  trio: Payout[];
  exacta: Payout[];
  quinella: Payout[];
  quinella_place: Payout[];
  win: Payout[];
  place: Payout[];
}

export interface Payout {
  /** `1-2-3` or `1=2=3`. Null for a bet type that was not settled; see `label`. */
  combination: string | null;
  /** In yen. Null when the amount could not be read, which is not a payout of zero. */
  amount: number | null;
  /** What the page prints in place of a combination, such as `特払` or `不成立`. */
  label: string | null;
}

const NO_START: Start = { course_number: null, start_timing_source: null, start_timing: null };

const NO_FINISH: Finish = {
  place_number_source: null,
  place_number: null,
  number_source: null,
  number: null,
  name: null,
};

export function parseResult(page: PageDocument, race: Race): Result {
  const details = `${blockPath(page, 6)}/div[2]`;
  const technique = page.text(`${details}/div[1]/div[2]/div[2]/table/tbody/tr/td`);

  return {
    ...raceIdentity(race),
    ...parseWaterConditions(page, `${details}/div[1]/div[1]/div/div[1]`),
    technique_number_source: technique,
    technique_number: numberByName(TECHNIQUES, technique),
    remarks: page.text(`${details}/div[2]/table/tbody/tr/td`),
    racers: parseRacers(page),
    payouts: parsePayouts(page),
    refunds: parseRefunds(page, `${details}/div[1]/div[2]/div[1]/table/tbody/tr/td/div`),
  };
}

function parseRacers(page: PageDocument): Result['racers'] {
  const block = blockPath(page, 5);
  const startTable = `${block}/div[2]/div/table/tbody`;
  const finishTable = `${block}/div[1]/div/table`;

  // For the first few dozen minutes after a race is confirmed the payouts are
  // out but the result is not. That leaves one block out, and the payouts stand
  // in its place, so make sure that the first cell holds a finishing place.
  const isPublished =
    numberByShortName(PLACES, page.text(`${finishTable}/tbody[1]/tr/td[1]`)) !== null;

  if (!isPublished) {
    return forEachBoat((boat) => ({ entry_number: boat, ...NO_START, ...NO_FINISH }));
  }

  // The page splits a boat across two tables. The start display is ordered by
  // course, so a boat's course is the row it stands in rather than anything
  // printed; the other one is ordered by finishing place.
  const starts = readBoatRows<Start>(
    page,
    (course) => `${startTable}/tr[${course}]/td/div/span[1]`,
    (course, isNumbered) => ({
      course_number: isNumbered ? course : null,
      ...parseStartTiming(page.text(`${startTable}/tr[${course}]/td/div/span[3]/span`)),
    }),
  );

  const finishes = readBoatRows<Finish>(
    page,
    (position) => `${finishTable}/tbody[${position}]/tr/td[2]`,
    (position) => {
      const row = `${finishTable}/tbody[${position}]/tr`;
      const place = page.text(`${row}/td[1]`);
      const number = page.text(`${row}/td[3]/span[1]`);

      return {
        place_number_source: place,
        place_number: numberByShortName(PLACES, place),
        number_source: number,
        number: toInt(number),
        name: parseRacerName(page.text(`${row}/td[3]/span[2]`)),
      };
    },
  );

  return forEachBoat((boat) => ({
    entry_number: boat,
    ...(starts.get(boat) ?? NO_START),
    ...(finishes.get(boat) ?? NO_FINISH),
  }));
}

function parsePayouts(page: PageDocument): Payouts {
  const table = `${blockPath(page, 6)}/div[1]/div/table`;

  // A combination is printed one character to a span, separators included.
  const read = (section: number, rowCount: number, spanCount: number): Payout[] =>
    Array.from({ length: rowCount }, (_, index) =>
      parsePayoutRow(page, `${table}/tbody[${section}]`, index + 1, spanCount),
    ).filter(({ combination, label }) => combination !== null || label !== null);

  return {
    trifecta: read(1, 2, 5),
    trio: read(2, 2, 5),
    exacta: read(3, 3, 3),
    quinella: read(4, 3, 3),
    quinella_place: read(5, 5, 3),
    win: read(6, 2, 1),
    place: read(7, 3, 1),
  };
}

/**
 * A row that names a combination but no readable amount points at the page
 * having changed rather than at the state of the race. It is kept with the
 * amount missing, because leaving it out would take the evidence with it.
 */
function parsePayoutRow(
  page: PageDocument,
  section: string,
  row: number,
  spanCount: number,
): Payout {
  // The name of the bet type spans all rows, in front of the first one only.
  const offset = row === 1 ? 1 : 0;
  const cell = `${section}/tr[${row}]/td[${1 + offset}]`;

  const combination = Array.from(
    { length: spanCount },
    (_, index) => page.text(`${cell}/div/div/span[${index + 1}]`) ?? '',
  ).join('');

  return {
    combination: combination || null,
    amount: parseAmount(page.text(`${section}/tr[${row}]/td[${2 + offset}]/span`)),
    label: combination === '' ? page.text(cell) : null,
  };
}

function parseAmount(value: string | null): number | null {
  const amount = toExactNumber(value?.replaceAll(/[¥,]/g, '') ?? null);

  return amount !== null && amount >= 0 ? Math.trunc(amount) : null;
}

/** The boats are laid out three to a row, and the cells left over are blank. */
function parseRefunds(page: PageDocument, cell: string): BoatNumber[] {
  return [1, 2]
    .flatMap((row) => [1, 2, 3].map((column) => `${cell}/div[${row}]/span[${column}]`))
    .map((path) => toBoatNumber(page.text(path)))
    .filter((boat) => boat !== null);
}
