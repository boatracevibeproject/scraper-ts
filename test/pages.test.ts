import { describe, expect, it } from 'vitest';
import { NullPageArchive, Scraper } from '../src/index.js';
import {
  expected,
  FakeHttpClient,
  fixture,
  fixtureNameFor,
  SpyRateLimiter,
  withExtraBlock,
} from './helpers.js';

function scraperFor(page?: string): Scraper {
  return new Scraper({
    httpClient: new FakeHttpClient(() =>
      page === undefined ? undefined : { body: fixture(page) },
    ),
    rateLimiter: new SpyRateLimiter(),
    archive: new NullPageArchive(),
  });
}

/** The PHP version prints whole numbers without `.0`, which JSON reads back as the same number. */
describe('returns what the PHP version returns', () => {
  it.each([
    ['20170331-24-1', '2017-03-31', 24, 1],
    ['20191014-02-1', '2019-10-14', 2, 1],
  ])('for the program of %s', async (id, date, stadiumNumber, raceNumber) => {
    expect(await scraperFor().scrapeProgram(date, stadiumNumber, raceNumber)).toStrictEqual(
      expected(`program-${id}`),
    );
  });

  it.each([
    ['20170331-24-1', '2017-03-31', 24, 1],
    ['20191014-02-1', '2019-10-14', 2, 1],
    ['20260526-06-12', '2026-05-26', 6, 12],
  ])('for the preview of %s', async (id, date, stadiumNumber, raceNumber) => {
    expect(await scraperFor().scrapePreview(date, stadiumNumber, raceNumber)).toStrictEqual(
      expected(`preview-${id}`),
    );
  });

  it.each([
    ['20170331-24-1', '2017-03-31', 24, 1],
    ['20191014-02-1', '2019-10-14', 2, 1],
    ['20260722-09-10', '2026-07-22', 9, 10],
    ['20260729-17-11', '2026-07-29', 17, 11],
  ])('for the result of %s', async (id, date, stadiumNumber, raceNumber) => {
    expect(await scraperFor().scrapeResult(date, stadiumNumber, raceNumber)).toStrictEqual(
      expected(`result-${id}`),
    );
  });

  it('for a result with a payout whose amount cannot be read', async () => {
    const result = await scraperFor('raceresult-missing-amount.html').scrapeResult(
      '2026-05-31',
      6,
      12,
    );

    expect(result).toStrictEqual(expected('result-missing-amount'));
    expect(result.payouts.trifecta).toStrictEqual([
      { combination: '1-5-4', amount: null, label: null },
    ]);
  });

  it.each([
    ['20170331-24-1', '2017-03-31', 24, 1],
    ['20191014-02-1', '2019-10-14', 2, 1],
  ])('for the odds of %s', async (id, date, stadiumNumber, raceNumber) => {
    expect(await scraperFor().scrapeOdds(date, stadiumNumber, raceNumber)).toStrictEqual(
      expected(`odds-${id}`),
    );
  });

  it('for the open stadiums', async () => {
    expect(await scraperFor().scrapeStadium('2017-03-31')).toStrictEqual(
      expected('index-20170331'),
    );
  });

  it('for a list with a stadium it does not know, which is left out', async () => {
    const stadiums = await scraperFor('index-unknown-stadium.html').scrapeStadium('2017-03-31');

    expect(stadiums).toStrictEqual(expected('index-unknown-stadium'));
    expect(stadiums[4]).toBeUndefined();
  });
});

it('reads a page the same when one more list moves its blocks down', async () => {
  const scraper = new Scraper({
    httpClient: new FakeHttpClient((url) => ({
      body: withExtraBlock(fixture(fixtureNameFor(url))),
    })),
    rateLimiter: new SpyRateLimiter(),
    archive: new NullPageArchive(),
  });

  expect(await scraper.scrapeProgram('2017-03-31', 24, 1)).toStrictEqual(
    expected('program-20170331-24-1'),
  );
  expect(await scraper.scrapePreview('2017-03-31', 24, 1)).toStrictEqual(
    expected('preview-20170331-24-1'),
  );
  expect(await scraper.scrapeResult('2017-03-31', 24, 1)).toStrictEqual(
    expected('result-20170331-24-1'),
  );
  expect(await scraper.scrapeOdds('2017-03-31', 24, 1)).toStrictEqual(
    expected('odds-20170331-24-1'),
  );
});
