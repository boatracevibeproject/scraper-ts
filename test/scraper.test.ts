import { afterEach, describe, expect, it, vi } from 'vitest';
import { PageFetchError, RetryPolicy, Scraper, type ScraperOptions } from '../src/index.js';
import {
  expected,
  FakeHttpClient,
  InMemoryPageArchive,
  MAINTENANCE_PAGE,
  SpyRateLimiter,
} from './helpers.js';

function setUp(options: ScraperOptions = {}, httpClient = new FakeHttpClient()) {
  const rateLimiter = new SpyRateLimiter();
  const scraper = new Scraper({
    httpClient,
    rateLimiter,
    archive: new InMemoryPageArchive(),
    ...options,
  });

  return { scraper, httpClient, rateLimiter };
}

/** Answers with a maintenance page for the first requests of a page, as many as it is told. */
function failingClient(failures: Record<string, number>): FakeHttpClient {
  const left = new Map(Object.entries(failures));

  return new FakeHttpClient((url) => {
    const page = new URL(url).pathname.split('/').at(-1) ?? '';
    const count = left.get(page) ?? 0;
    left.set(page, count - 1);

    return count > 0 ? { body: MAINTENANCE_PAGE } : undefined;
  });
}

const pagesOf = (client: FakeHttpClient) => client.requestedPages.map((page) => page.split('-')[0]);

afterEach(() => {
  vi.useRealTimers();
});

describe('Scraper', () => {
  it.each([0, 25, 1.5, Number.NaN])('refuses the stadium number %d', async (stadiumNumber) => {
    await expect(setUp().scraper.scrapeResult('2017-03-31', stadiumNumber, 1)).rejects.toThrow(
      RangeError,
    );
  });

  it.each([0, 13, 1.5])('refuses the race number %d', async (raceNumber) => {
    await expect(setUp().scraper.scrapeOdds('2017-03-31', 24, raceNumber)).rejects.toThrow(
      RangeError,
    );
  });

  it('shares the archived odds pages among its methods', async () => {
    const { scraper, httpClient } = setUp();

    await scraper.scrapeOdds('2017-03-31', 24, 1);
    expect(pagesOf(httpClient)).toEqual(['odds3t', 'odds3f', 'odds2tf', 'oddsk', 'oddstf']);

    await scraper.scrapeWin('2017-03-31', 24, 1);
    await scraper.scrapePlace('2017-03-31', 24, 1);
    await scraper.scrapeExacta('2017-03-31', 24, 1);
    await scraper.scrapeQuinella('2017-03-31', 24, 1);
    await scraper.scrapeTriple('2017-03-31', 24, 1);
    expect(httpClient.requestedPages).toHaveLength(5);
  });

  it('returns only the bet types it was asked for', async () => {
    const { scraper } = setUp();
    const odds = expected('odds-20170331-24-1') as Record<string, unknown>;
    const pick = (...betTypes: string[]) =>
      Object.fromEntries(
        ['date', 'stadium_number', 'race_number', ...betTypes].map((key) => [key, odds[key]]),
      );

    expect(await scraper.scrapeSingle('2017-03-31', 24, 1)).toEqual(pick('win', 'place'));
    expect(await scraper.scrapePair('2017-03-31', 24, 1)).toEqual(
      pick('exacta', 'quinella', 'quinella_place'),
    );
    expect(await scraper.scrapeTriple('2017-03-31', 24, 1)).toEqual(pick('trifecta', 'trio'));
  });

  it('gives the same result for calls that run side by side', async () => {
    const { scraper } = setUp();
    const [program, preview, result] = await Promise.all([
      scraper.scrapeProgram('2017-03-31', 24, 1),
      scraper.scrapePreview('2017-03-31', 24, 1),
      scraper.scrapeResult('2017-03-31', 24, 1),
    ]);

    expect(program).toEqual(expected('program-20170331-24-1'));
    expect(preview).toEqual(expected('preview-20170331-24-1'));
    expect(result).toEqual(expected('result-20170331-24-1'));
  });

  it('retries only the page that failed, and gives each page its own attempts', async () => {
    const httpClient = failingClient({ odds3t: 1, oddstf: 2 });
    const { scraper, rateLimiter } = setUp(
      { retryPolicy: new RetryPolicy({ maxAttempts: 3, retryDelayMs: 0 }) },
      httpClient,
    );

    expect(await scraper.scrapeOdds('2017-03-31', 24, 1)).toEqual(expected('odds-20170331-24-1'));
    expect(pagesOf(httpClient)).toEqual([
      'odds3t',
      'odds3t',
      'odds3f',
      'odds2tf',
      'oddsk',
      'oddstf',
      'oddstf',
      'oddstf',
    ]);
    expect(rateLimiter.calls).toBe(8);
  });

  it('gives up once a page has used up its attempts', async () => {
    const httpClient = failingClient({ odds3f: 99 });
    const { scraper } = setUp(
      { retryPolicy: new RetryPolicy({ maxAttempts: 3, retryDelayMs: 0 }) },
      httpClient,
    );

    await expect(scraper.scrapeOdds('2017-03-31', 24, 1)).rejects.toThrow(PageFetchError);
    expect(pagesOf(httpClient)).toEqual(['odds3t', 'odds3f', 'odds3f', 'odds3f']);
  });

  it('settles what today means once for a set of odds', async () => {
    vi.useFakeTimers({ now: new Date('2017-03-31T23:59:59+09:00'), toFake: ['Date'] });
    const httpClient = new FakeHttpClient(() => {
      vi.setSystemTime(new Date('2017-04-01T00:00:01+09:00'));

      return undefined;
    });

    const odds = await setUp({}, httpClient).scraper.scrapeOdds('today', 24, 1);

    expect(odds.date).toBe('2017-03-31');
    expect(new Set(httpClient.requestedPages.map((page) => page.split('-')[1]))).toEqual(
      new Set(['20170331']),
    );
  });
});
