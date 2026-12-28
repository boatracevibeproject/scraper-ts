import { describe, expect, it } from 'vitest';
import {
  BatchScraper,
  NullPageArchive,
  PageFetchError,
  RetryPolicy,
  Scraper,
} from '../src/index.js';
import { expected, FakeHttpClient, fixture, MAINTENANCE_PAGE, SpyRateLimiter } from './helpers.js';

function setUp(httpClient = new FakeHttpClient()) {
  const batchScraper = new BatchScraper(
    new Scraper({
      httpClient,
      rateLimiter: new SpyRateLimiter(),
      archive: new NullPageArchive(),
      retryPolicy: new RetryPolicy({ maxAttempts: 1 }),
    }),
  );

  return { batchScraper, httpClient };
}

/** Answers every race page with the page of one race. */
const oneResultForAll = () =>
  new FakeHttpClient((url) =>
    url.includes('/index?') ? undefined : { body: fixture('raceresult-20170331-24-1.html') },
  );

const RACE = { stadiumNumbers: [24], raceNumbers: [1] };

describe('BatchScraper', () => {
  it('returns each race under its stadium and race number', async () => {
    const { batchScraper } = setUp();

    expect(await batchScraper.scrapeProgram('2017-03-31', RACE)).toEqual({
      24: { 1: expected('program-20170331-24-1') },
    });
    expect(await batchScraper.scrapePreview('2017-03-31', RACE)).toEqual({
      24: { 1: expected('preview-20170331-24-1') },
    });
    expect(await batchScraper.scrapeResult('2017-03-31', RACE)).toEqual({
      24: { 1: expected('result-20170331-24-1') },
    });
    expect(await batchScraper.scrapeOdds('2017-03-31', RACE)).toEqual({
      24: { 1: expected('odds-20170331-24-1') },
    });
  });

  it.each([
    'scrapeSingle',
    'scrapeWin',
    'scrapePlace',
    'scrapePair',
    'scrapeExacta',
    'scrapeQuinella',
    'scrapeQuinellaPlace',
    'scrapeTriple',
    'scrapeTrifecta',
    'scrapeTrio',
  ] as const)('%s returns what the scraper returns', async (method) => {
    const scraper = new Scraper({
      httpClient: new FakeHttpClient(),
      rateLimiter: new SpyRateLimiter(),
      archive: new NullPageArchive(),
    });

    expect(await new BatchScraper(scraper)[method]('2017-03-31', RACE)).toEqual({
      24: { 1: await scraper[method]('2017-03-31', 24, 1) },
    });
  });

  it('covers every race at every open stadium by default', async () => {
    const { batchScraper, httpClient } = setUp(oneResultForAll());

    const results = await batchScraper.scrapeResult('2017-03-31');

    expect(Object.keys(results).map(Number)).toEqual([4, 5, 6, 10, 15, 18, 23, 24]);
    expect(Object.keys(results[24] ?? {})).toHaveLength(12);
    expect(httpClient.requestedPages).toHaveLength(1 + 8 * 12);
  });

  it('skips stadiums that are not open and numbers given twice', async () => {
    const { batchScraper, httpClient } = setUp(oneResultForAll());

    await batchScraper.scrapeResult('2017-03-31', {
      stadiumNumbers: [24, 1, 24, 4],
      raceNumbers: [2, 1, 2],
    });

    expect(httpClient.requestedPages).toEqual([
      'index-20170331',
      'raceresult-20170331-24-2',
      'raceresult-20170331-24-1',
      'raceresult-20170331-04-2',
      'raceresult-20170331-04-1',
    ]);
  });

  describe('when a race cannot be scraped', () => {
    const allRacesBroken = () =>
      new FakeHttpClient((url) =>
        url.includes('/index?') ? undefined : { body: MAINTENANCE_PAGE },
      );
    const races = { stadiumNumbers: [18, 24], raceNumbers: [1, 2] };

    it('stops at the first one without a handler', async () => {
      const { batchScraper, httpClient } = setUp(allRacesBroken());

      await expect(batchScraper.scrapeResult('2017-03-31', races)).rejects.toThrow(PageFetchError);
      expect(httpClient.requestedPages).toHaveLength(2);
    });

    it('reports each one and goes on with a handler', async () => {
      const { batchScraper } = setUp(allRacesBroken());
      const failures: unknown[] = [];

      const results = await batchScraper.scrapeResult('2017-03-31', {
        ...races,
        onError: (error, stadiumNumber, raceNumber) => {
          expect(error).toBeInstanceOf(PageFetchError);
          failures.push([stadiumNumber, raceNumber]);
        },
      });

      expect(failures).toEqual([
        [18, 1],
        [18, 2],
        [24, 1],
        [24, 2],
      ]);
      expect(results).toEqual({});
    });

    it('stops when the handler throws', async () => {
      const { batchScraper, httpClient } = setUp(allRacesBroken());
      const enough = new Error('enough');

      await expect(
        batchScraper.scrapeResult('2017-03-31', {
          ...races,
          onError: async () => {
            throw enough;
          },
        }),
      ).rejects.toBe(enough);
      expect(httpClient.requestedPages).toHaveLength(2);
    });

    it('rejects all the same when the open stadiums cannot be found out', async () => {
      const { batchScraper } = setUp(new FakeHttpClient(() => ({ body: MAINTENANCE_PAGE })));

      await expect(
        batchScraper.scrapeResult('2017-03-31', { ...races, onError: () => {} }),
      ).rejects.toThrow(PageFetchError);
    });
  });
});
