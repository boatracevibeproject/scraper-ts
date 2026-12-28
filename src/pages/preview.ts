import type { Race } from '../archive/page-key.js';
import { numberByShortName, PARTS, type PartNumber } from '../codes.js';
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
import { parseStartTiming, type StartTiming } from './start-timing.js';
import { parseWaterConditions, type WaterConditions } from './water-conditions.js';

/** 直前情報 */
export interface Preview extends RaceIdentity, WeatherAsOf, WaterConditions {
  /** All six boats, whether or not the page prints them. */
  racers: Record<BoatNumber, PreviewRacer>;
}

/** When the water conditions were measured. */
export interface WeatherAsOf {
  weather_as_of_source: string | null;
  weather_as_of_race_number: number | null;
  /** `HH:MM` */
  weather_as_of_time: string | null;
}

export interface PreviewRacer extends ExhibitionStart, ExhibitionRun {
  entry_number: BoatNumber;
}

interface ExhibitionStart extends StartTiming {
  course_number: BoatNumber | null;
}

interface ExhibitionRun {
  weight_source: string | null;
  /** In kilograms. */
  weight: number | null;
  weight_adjustment_source: string | null;
  /** In kilograms. */
  weight_adjustment: number | null;
  exhibition_time_source: string | null;
  /** In seconds. */
  exhibition_time: number | null;
  tilt_adjustment_source: string | null;
  tilt_adjustment: number | null;
  /** The wording printed when the propeller was exchanged, such as `新`. */
  propeller: string | null;
  /** Empty when nothing was exchanged, null while the preview is not published. */
  parts: ExchangedPart[] | null;
}

export interface ExchangedPart {
  part_number_source: string;
  part_number: PartNumber | null;
  /** Null for a part that is printed without a quantity. */
  quantity: number | null;
}

const NO_START: ExhibitionStart = {
  course_number: null,
  start_timing_source: null,
  start_timing: null,
};

const NO_RUN: ExhibitionRun = {
  weight_source: null,
  weight: null,
  weight_adjustment_source: null,
  weight_adjustment: null,
  exhibition_time_source: null,
  exhibition_time: null,
  tilt_adjustment_source: null,
  tilt_adjustment: null,
  propeller: null,
  parts: null,
};

export function parsePreview(page: PageDocument, race: Race): Preview {
  const block = blockPath(page, 5);
  const water = `${block}/div[2]/div[2]`;

  // The page splits a boat across two tables. The start display is ordered by
  // course, so a boat's course is the row it stands in rather than anything
  // printed; the other one is ordered by boat and carries the exhibition run.
  const startTable = `${block}/div[2]/div[1]/table/tbody`;
  const starts = readBoatRows<ExhibitionStart>(
    page,
    (course) => `${startTable}/tr[${course}]/td/div/span[1]`,
    (course, isNumbered) => ({
      course_number: isNumbered ? course : null,
      ...parseStartTiming(page.text(`${startTable}/tr[${course}]/td/div/span[3]`)),
    }),
  );

  const runTable = `${block}/div[1]/div[1]/table`;
  const runs = readBoatRows(
    page,
    (position) => `${runTable}/tbody[${position}]/tr[1]/td[1]`,
    (position) => parseRun(page, `${runTable}/tbody[${position}]`),
  );

  return {
    ...raceIdentity(race),
    ...parseWeatherAsOf(page.text(`${water}/p`)),
    ...parseWaterConditions(page, `${water}/div[1]`),
    racers: forEachBoat((boat) => ({
      entry_number: boat,
      ...(starts.get(boat) ?? NO_START),
      ...(runs.get(boat) ?? NO_RUN),
    })),
  };
}

/**
 * Reads the heading of the water conditions, which is the only place that says
 * when they were measured. Two forms exist, and which one a page shows is
 * decided by the race number rather than by the state of the page:
 *
 * - `11R時点`: the conditions when race 11 ran. A race's page carries those of
 *   the race before it, and freezes on them; until that race has run it shows
 *   older ones. A caller that wants the values that will stay has to compare
 *   this with its own race number minus one.
 * - `18:04現在`: a live reading, restated as the clock moves. Race 1 has no race
 *   before it and shows this form all day, so it never settles.
 *
 * An unknown wording stays in the source with both values null, so that it is
 * not mistaken for a settled reading.
 */
export function parseWeatherAsOf(heading: string | null): WeatherAsOf {
  const source = heading?.replace(/^水面気象情報\s*/, '') || null;

  return {
    weather_as_of_source: source,
    weather_as_of_race_number: toInt(/^(\d{1,2})R時点$/.exec(source ?? '')?.[1] ?? null),
    weather_as_of_time: /^(\d{1,2}:\d{2})現在$/.exec(source ?? '')?.[1] ?? null,
  };
}

function parseRun(page: PageDocument, row: string): ExhibitionRun {
  const weight = page.text(`${row}/tr[1]/td[4]`);
  const weightAdjustment = page.text(`${row}/tr[3]/td[1]`);
  const exhibitionTime = page.text(`${row}/tr[1]/td[5]`);
  const tiltAdjustment = page.text(`${row}/tr[1]/td[6]`);
  const partsCell = `${row}/tr[1]/td[8]`;

  return {
    weight_source: weight,
    weight: toFloat(weight),
    weight_adjustment_source: weightAdjustment,
    weight_adjustment: toFloat(weightAdjustment),
    exhibition_time_source: exhibitionTime,
    exhibition_time: toFloat(exhibitionTime),
    tilt_adjustment_source: tiltAdjustment,
    tilt_adjustment: toFloat(tiltAdjustment),
    propeller: page.text(`${row}/tr[1]/td[7]`),
    parts: page.has(partsCell) ? page.texts(`${partsCell}/ul/li`).map(parsePart) : null,
  };
}

/**
 * Either a short name alone (`キャブ`) or one followed by a quantity
 * (`ピストン×2`). A single ring is printed as `リング×1`, so a missing quantity
 * means that the part is not counted, not that there is one of it.
 */
export function parsePart(value: string): ExchangedPart {
  const match = /^(.+?)×(\d+)$/.exec(value);
  const shortName = match?.[1] ?? value;

  return {
    part_number_source: shortName,
    part_number: numberByShortName(PARTS, shortName),
    quantity: toInt(match?.[2] ?? null),
  };
}
