import type {
  ExactaAndQuinellaOdds,
  Odds,
  PairOdds,
  QuinellaPlaceOdds,
  TrifectaOdds,
  TrioOdds,
  TripleOdds,
  WinAndPlaceOdds,
} from './pages/odds.js';
import type { Preview } from './pages/preview.js';
import type { Program } from './pages/program.js';
import type { Result } from './pages/result.js';
import { type DateInput, toRaceDate } from './race-date.js';
import { type ScrapeOptions, Scraper } from './scraper.js';

export interface BatchScrapeOptions extends ScrapeOptions {
  /** Every stadium open on the day by default. One that is not open is skipped. */
  readonly stadiumNumbers?: readonly number[];
  /** All twelve races by default. */
  readonly raceNumbers?: readonly number[];
  /**
   * Called for a race that could not be scraped, which is then left out of the
   * result while the others go on. Without it, the first failure ends the whole
   * batch. Throwing from it ends the batch as well.
   */
  readonly onError?: (
    error: unknown,
    stadiumNumber: number,
    raceNumber: number,
  ) => void | Promise<void>;
}

/** `[stadiumNumber][raceNumber]` */
export type Batch<T> = Record<number, Record<number, T>>;

type ScrapeRace<T> = (
  date: DateInput,
  stadiumNumber: number,
  raceNumber: number,
  options: ScrapeOptions,
) => Promise<T>;

/**
 * Has the same methods as {@link Scraper}, each going through the races of a
 * day one after another. All work is done by the scraper it is given, so
 * archive, pacing and retries are those of that instance.
 */
export class BatchScraper {
  readonly #scraper: Scraper;

  /**
   * @throws {PageArchiveError} when no scraper is given and the default archive cannot be set up
   */
  constructor(scraper: Scraper = new Scraper()) {
    this.#scraper = scraper;
  }

  /** 出走表 */
  scrapeProgram(date: DateInput, options: BatchScrapeOptions = {}): Promise<Batch<Program>> {
    return this.#scrape((...race) => this.#scraper.scrapeProgram(...race), date, options);
  }

  /** 直前情報 */
  scrapePreview(date: DateInput, options: BatchScrapeOptions = {}): Promise<Batch<Preview>> {
    return this.#scrape((...race) => this.#scraper.scrapePreview(...race), date, options);
  }

  /** 結果 */
  scrapeResult(date: DateInput, options: BatchScrapeOptions = {}): Promise<Batch<Result>> {
    return this.#scrape((...race) => this.#scraper.scrapeResult(...race), date, options);
  }

  /** 全オッズ */
  scrapeOdds(date: DateInput, options: BatchScrapeOptions = {}): Promise<Batch<Odds>> {
    return this.#scrape((...race) => this.#scraper.scrapeOdds(...race), date, options);
  }

  /** 3連単・3連複 */
  scrapeTriple(date: DateInput, options: BatchScrapeOptions = {}): Promise<Batch<TripleOdds>> {
    return this.#scrape((...race) => this.#scraper.scrapeTriple(...race), date, options);
  }

  /** 2連単・2連複・拡連複 */
  scrapePair(date: DateInput, options: BatchScrapeOptions = {}): Promise<Batch<PairOdds>> {
    return this.#scrape((...race) => this.#scraper.scrapePair(...race), date, options);
  }

  /** 単勝・複勝 */
  scrapeSingle(date: DateInput, options: BatchScrapeOptions = {}): Promise<Batch<WinAndPlaceOdds>> {
    return this.#scrape((...race) => this.#scraper.scrapeSingle(...race), date, options);
  }

  /** 単勝。複勝と同じページにあるため、両方を返す。 */
  scrapeWin(date: DateInput, options: BatchScrapeOptions = {}): Promise<Batch<WinAndPlaceOdds>> {
    return this.scrapeSingle(date, options);
  }

  /** 複勝。単勝と同じページにあるため、両方を返す。 */
  scrapePlace(date: DateInput, options: BatchScrapeOptions = {}): Promise<Batch<WinAndPlaceOdds>> {
    return this.scrapeSingle(date, options);
  }

  /** 2連単。2連複と同じページにあるため、両方を返す。 */
  scrapeExacta(
    date: DateInput,
    options: BatchScrapeOptions = {},
  ): Promise<Batch<ExactaAndQuinellaOdds>> {
    return this.#scrape((...race) => this.#scraper.scrapeExacta(...race), date, options);
  }

  /** 2連複。2連単と同じページにあるため、両方を返す。 */
  scrapeQuinella(
    date: DateInput,
    options: BatchScrapeOptions = {},
  ): Promise<Batch<ExactaAndQuinellaOdds>> {
    return this.scrapeExacta(date, options);
  }

  /** 拡連複 */
  scrapeQuinellaPlace(
    date: DateInput,
    options: BatchScrapeOptions = {},
  ): Promise<Batch<QuinellaPlaceOdds>> {
    return this.#scrape((...race) => this.#scraper.scrapeQuinellaPlace(...race), date, options);
  }

  /** 3連単 */
  scrapeTrifecta(date: DateInput, options: BatchScrapeOptions = {}): Promise<Batch<TrifectaOdds>> {
    return this.#scrape((...race) => this.#scraper.scrapeTrifecta(...race), date, options);
  }

  /** 3連複 */
  scrapeTrio(date: DateInput, options: BatchScrapeOptions = {}): Promise<Batch<TrioOdds>> {
    return this.#scrape((...race) => this.#scraper.scrapeTrio(...race), date, options);
  }

  /**
   * `onError` does not cover finding out which stadiums are open: without that
   * there are no races to go through, so that failure always rejects.
   */
  async #scrape<T>(
    scrapeRace: ScrapeRace<T>,
    date: DateInput,
    { stadiumNumbers, raceNumbers, forceRefresh = false, onError }: BatchScrapeOptions,
  ): Promise<Batch<T>> {
    // Fixed once, so that `today` cannot turn into another day on the way.
    const raceDate = toRaceDate(date);

    const open = Object.keys(await this.#scraper.scrapeStadium(raceDate, { forceRefresh })).map(
      Number,
    );
    const stadiums = stadiumNumbers?.length
      ? [...new Set(stadiumNumbers)].filter((stadiumNumber) => open.includes(stadiumNumber))
      : open;
    const races = raceNumbers?.length ? [...new Set(raceNumbers)] : ALL_RACES;

    const batch: Batch<T> = {};

    for (const stadiumNumber of stadiums) {
      for (const raceNumber of races) {
        try {
          const scraped = await scrapeRace(raceDate, stadiumNumber, raceNumber, { forceRefresh });

          batch[stadiumNumber] ??= {};
          batch[stadiumNumber][raceNumber] = scraped;
        } catch (error) {
          if (onError === undefined) {
            throw error;
          }

          await onError(error, stadiumNumber, raceNumber);
        }
      }
    }

    return batch;
  }
}

const ALL_RACES: readonly number[] = Array.from({ length: 12 }, (_, index) => index + 1);
