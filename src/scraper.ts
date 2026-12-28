import { type ArchivePolicy, DateBasedArchivePolicy } from './archive/archive-policy.js';
import { FilesystemPageArchive } from './archive/filesystem-page-archive.js';
import type { PageArchive } from './archive/page-archive.js';
import { PageFetcher } from './archive/page-fetcher.js';
import { PageKey, type Race, type RacePageName } from './archive/page-key.js';
import { BrowserHttpClient } from './http/browser-http-client.js';
import type { HttpClient } from './http/http-client.js';
import type { Logger } from './logger.js';
import type { PageDocument } from './page-document.js';
import {
  type ExactaAndQuinellaOdds,
  type Odds,
  type PairOdds,
  parseExactaAndQuinellaOdds,
  parseQuinellaPlaceOdds,
  parseTrifectaOdds,
  parseTrioOdds,
  parseWinAndPlaceOdds,
  type QuinellaPlaceOdds,
  type TrifectaOdds,
  type TrioOdds,
  type TripleOdds,
  type WinAndPlaceOdds,
} from './pages/odds.js';
import { type Preview, parsePreview } from './pages/preview.js';
import { type Program, parseProgram } from './pages/program.js';
import { parseResult, type Result } from './pages/result.js';
import { type OpenStadiums, parseStadiumIndex } from './pages/stadium-index.js';
import { type DateInput, toRaceDate } from './race-date.js';
import type { RateLimiter } from './rate-limiting/rate-limiter.js';
import { ThrottleRateLimiter } from './rate-limiting/throttle-rate-limiter.js';
import { RetryPolicy } from './retry/retry-policy.js';
import { assertRaceNumber, assertStadiumNumber } from './validation.js';

export interface ScraperOptions {
  /** A {@link BrowserHttpClient} by default. */
  readonly httpClient?: HttpClient;
  /** One request per second by default. */
  readonly rateLimiter?: RateLimiter;
  /** A folder of the user's own under the temporary directory by default. */
  readonly archive?: PageArchive;
  /** Archives the days before today by default. */
  readonly archivePolicy?: ArchivePolicy;
  /** Three attempts, three seconds apart, by default. */
  readonly retryPolicy?: RetryPolicy;
  /** Told when the archive fails. Nobody is by default. */
  readonly logger?: Logger;
}

export interface ScrapeOptions {
  /** Fetches the page even if it is archived, and overwrites the archived one. */
  readonly forceRefresh?: boolean;
}

/**
 * Scrapes one race at a time; {@link BatchScraper} covers a whole day. All
 * state, such as the pacing of requests, belongs to the instance, so several
 * instances (one per proxy, say) never get in each other's way.
 *
 * A bet type that shares its page with others comes back with them, and a method
 * that reads several pages settles what `today` means once.
 *
 * Every method rejects with a `RangeError` for arguments out of range, and with
 * a {@link PageFetchError} when the page could not be had.
 */
export class Scraper {
  readonly #pageFetcher: PageFetcher;

  /**
   * @throws {PageArchiveError} when the default archive cannot be set up
   */
  constructor(options: ScraperOptions = {}) {
    this.#pageFetcher = new PageFetcher({
      httpClient: options.httpClient ?? new BrowserHttpClient(),
      rateLimiter: options.rateLimiter ?? new ThrottleRateLimiter(),
      archive: options.archive ?? FilesystemPageArchive.inTemporaryDirectory(),
      archivePolicy: options.archivePolicy ?? new DateBasedArchivePolicy(),
      retryPolicy: options.retryPolicy ?? new RetryPolicy(),
      logger: options.logger ?? null,
    });
  }

  /** 開催中の場 */
  async scrapeStadium(date: DateInput, options: ScrapeOptions = {}): Promise<OpenStadiums> {
    const key = PageKey.forStadiumIndex(toRaceDate(date));

    return parseStadiumIndex(await this.#pageFetcher.fetch(key, options.forceRefresh));
  }

  /** 出走表 */
  async scrapeProgram(
    date: DateInput,
    stadiumNumber: number,
    raceNumber: number,
    options: ScrapeOptions = {},
  ): Promise<Program> {
    return this.#scrape('racelist', parseProgram, date, stadiumNumber, raceNumber, options);
  }

  /** 直前情報 */
  async scrapePreview(
    date: DateInput,
    stadiumNumber: number,
    raceNumber: number,
    options: ScrapeOptions = {},
  ): Promise<Preview> {
    return this.#scrape('beforeinfo', parsePreview, date, stadiumNumber, raceNumber, options);
  }

  /** 結果 */
  async scrapeResult(
    date: DateInput,
    stadiumNumber: number,
    raceNumber: number,
    options: ScrapeOptions = {},
  ): Promise<Result> {
    return this.#scrape('raceresult', parseResult, date, stadiumNumber, raceNumber, options);
  }

  /** 全オッズ。5 ページを順に読む。 */
  async scrapeOdds(
    date: DateInput,
    stadiumNumber: number,
    raceNumber: number,
    options: ScrapeOptions = {},
  ): Promise<Odds> {
    const raceDate = toRaceDate(date);

    return {
      ...(await this.scrapeTriple(raceDate, stadiumNumber, raceNumber, options)),
      ...(await this.scrapePair(raceDate, stadiumNumber, raceNumber, options)),
      ...(await this.scrapeSingle(raceDate, stadiumNumber, raceNumber, options)),
    };
  }

  /** 3連単・3連複 */
  async scrapeTriple(
    date: DateInput,
    stadiumNumber: number,
    raceNumber: number,
    options: ScrapeOptions = {},
  ): Promise<TripleOdds> {
    const raceDate = toRaceDate(date);

    return {
      ...(await this.scrapeTrifecta(raceDate, stadiumNumber, raceNumber, options)),
      ...(await this.scrapeTrio(raceDate, stadiumNumber, raceNumber, options)),
    };
  }

  /** 2連単・2連複・拡連複 */
  async scrapePair(
    date: DateInput,
    stadiumNumber: number,
    raceNumber: number,
    options: ScrapeOptions = {},
  ): Promise<PairOdds> {
    const raceDate = toRaceDate(date);

    return {
      ...(await this.scrapeExacta(raceDate, stadiumNumber, raceNumber, options)),
      ...(await this.scrapeQuinellaPlace(raceDate, stadiumNumber, raceNumber, options)),
    };
  }

  /** 単勝・複勝 */
  async scrapeSingle(
    date: DateInput,
    stadiumNumber: number,
    raceNumber: number,
    options: ScrapeOptions = {},
  ): Promise<WinAndPlaceOdds> {
    return this.#scrape('oddstf', parseWinAndPlaceOdds, date, stadiumNumber, raceNumber, options);
  }

  /** 単勝。複勝と同じページにあるため、両方を返す。 */
  async scrapeWin(
    date: DateInput,
    stadiumNumber: number,
    raceNumber: number,
    options: ScrapeOptions = {},
  ): Promise<WinAndPlaceOdds> {
    return this.scrapeSingle(date, stadiumNumber, raceNumber, options);
  }

  /** 複勝。単勝と同じページにあるため、両方を返す。 */
  async scrapePlace(
    date: DateInput,
    stadiumNumber: number,
    raceNumber: number,
    options: ScrapeOptions = {},
  ): Promise<WinAndPlaceOdds> {
    return this.scrapeSingle(date, stadiumNumber, raceNumber, options);
  }

  /** 2連単。2連複と同じページにあるため、両方を返す。 */
  async scrapeExacta(
    date: DateInput,
    stadiumNumber: number,
    raceNumber: number,
    options: ScrapeOptions = {},
  ): Promise<ExactaAndQuinellaOdds> {
    return this.#scrape(
      'odds2tf',
      parseExactaAndQuinellaOdds,
      date,
      stadiumNumber,
      raceNumber,
      options,
    );
  }

  /** 2連複。2連単と同じページにあるため、両方を返す。 */
  async scrapeQuinella(
    date: DateInput,
    stadiumNumber: number,
    raceNumber: number,
    options: ScrapeOptions = {},
  ): Promise<ExactaAndQuinellaOdds> {
    return this.scrapeExacta(date, stadiumNumber, raceNumber, options);
  }

  /** 拡連複 */
  async scrapeQuinellaPlace(
    date: DateInput,
    stadiumNumber: number,
    raceNumber: number,
    options: ScrapeOptions = {},
  ): Promise<QuinellaPlaceOdds> {
    return this.#scrape('oddsk', parseQuinellaPlaceOdds, date, stadiumNumber, raceNumber, options);
  }

  /** 3連単 */
  async scrapeTrifecta(
    date: DateInput,
    stadiumNumber: number,
    raceNumber: number,
    options: ScrapeOptions = {},
  ): Promise<TrifectaOdds> {
    return this.#scrape('odds3t', parseTrifectaOdds, date, stadiumNumber, raceNumber, options);
  }

  /** 3連複 */
  async scrapeTrio(
    date: DateInput,
    stadiumNumber: number,
    raceNumber: number,
    options: ScrapeOptions = {},
  ): Promise<TrioOdds> {
    return this.#scrape('odds3f', parseTrioOdds, date, stadiumNumber, raceNumber, options);
  }

  async #scrape<T>(
    pageName: RacePageName,
    parse: (page: PageDocument, race: Race) => T,
    date: DateInput,
    stadiumNumber: number,
    raceNumber: number,
    { forceRefresh }: ScrapeOptions,
  ): Promise<T> {
    assertStadiumNumber(stadiumNumber);
    assertRaceNumber(raceNumber);

    const race = { date: toRaceDate(date), stadiumNumber, raceNumber };
    const page = await this.#pageFetcher.fetch(PageKey.forRace(pageName, race), forceRefresh);

    return parse(page, race);
  }
}
