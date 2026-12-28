import { describe, expect, it } from 'vitest';
import { DateBasedArchivePolicy } from '../src/archive/archive-policy.js';
import type { PageArchive } from '../src/archive/page-archive.js';
import { PageFetcher } from '../src/archive/page-fetcher.js';
import { PageKey } from '../src/archive/page-key.js';
import { PageArchiveError, PageFetchError } from '../src/errors.js';
import type { HttpClient } from '../src/http/http-client.js';
import { japaneseDay } from '../src/race-date.js';
import { RetryPolicy } from '../src/retry/retry-policy.js';
import {
  bytes,
  FakeHttpClient,
  InMemoryPageArchive,
  MAINTENANCE_PAGE,
  SpyLogger,
  SpyRateLimiter,
} from './helpers.js';

const PAGE = bytes('<body><main><div><div><div><p>出走表</p></div></div></div></main></body>');
const OLD_PAGE = bytes('<body><main><div><div><div><p>古い</p></div></div></div></main></body>');

const PAST = PageKey.forRace('racelist', { date: '2017-03-31', stadiumNumber: 24, raceNumber: 1 });
const TODAY = PageKey.forRace('racelist', {
  date: japaneseDay(),
  stadiumNumber: 24,
  raceNumber: 1,
});

const PAST_CONTEXT = { date: '2017-03-31', page: 'racelist', stadiumNumber: 24, raceNumber: 1 };

function setUp({
  archive = new InMemoryPageArchive(),
  httpClient = new FakeHttpClient(() => ({ body: PAGE })),
}: {
  archive?: PageArchive;
  httpClient?: HttpClient;
} = {}) {
  const rateLimiter = new SpyRateLimiter();
  const logger = new SpyLogger();
  const fetcher = new PageFetcher({
    httpClient,
    rateLimiter,
    archive,
    archivePolicy: new DateBasedArchivePolicy(),
    retryPolicy: new RetryPolicy({ maxAttempts: 1 }),
    logger,
  });

  return { fetcher, archive, rateLimiter, logger };
}

function brokenArchive(broken: Partial<PageArchive>): PageArchive {
  return { get: async () => null, put: async () => {}, ...broken };
}

async function fail(error: Error): Promise<never> {
  throw error;
}

describe('PageFetcher', () => {
  it('fetches a past page once and reads it from the archive from then on', async () => {
    const { fetcher, archive, rateLimiter } = setUp();

    expect((await fetcher.fetch(PAST)).text('p')).toBe('出走表');
    expect((await fetcher.fetch(PAST)).text('p')).toBe('出走表');
    expect(rateLimiter.calls).toBe(1);
    expect(await archive.get(PAST)).toEqual(PAGE);
  });

  it('never archives a page of today', async () => {
    const { fetcher, archive, rateLimiter } = setUp();

    await fetcher.fetch(TODAY);
    await fetcher.fetch(TODAY);

    expect(rateLimiter.calls).toBe(2);
    expect(await archive.get(TODAY)).toBeNull();
  });

  it('fetches again and overwrites the archived page when told to', async () => {
    const { fetcher, archive } = setUp();
    await archive.put(PAST, OLD_PAGE);

    expect((await fetcher.fetch(PAST)).text('p')).toBe('古い');
    expect((await fetcher.fetch(PAST, true)).text('p')).toBe('出走表');
    expect((await fetcher.fetch(PAST)).text('p')).toBe('出走表');
  });

  it.each([
    ['a maintenance page', MAINTENANCE_PAGE],
    ['an empty body', bytes('')],
  ])('rejects %s and archives nothing', async (_, body) => {
    const { fetcher, archive } = setUp({ httpClient: new FakeHttpClient(() => ({ body })) });

    await expect(fetcher.fetch(PAST)).rejects.toThrow(PageFetchError);
    expect(await archive.get(PAST)).toBeNull();
  });

  it('reports a failed request with its cause', async () => {
    const cause = new Error('socket hang up');
    const { fetcher } = setUp({ httpClient: { get: () => fail(cause) } });

    await expect(fetcher.fetch(PAST)).rejects.toThrow(
      expect.objectContaining({
        name: 'PageFetchError',
        message: expect.stringContaining('socket hang up'),
        cause,
      }),
    );
  });

  it('returns a page that is not HTTP 200, but warns instead of archiving it', async () => {
    const { fetcher, archive, logger } = setUp({
      httpClient: new FakeHttpClient(() => ({ status: 503, body: PAGE })),
    });

    expect((await fetcher.fetch(PAST)).text('p')).toBe('出走表');
    expect(await archive.get(PAST)).toBeNull();
    expect(logger.records).toEqual([
      {
        message: expect.stringMatching(
          /2017-03-31 stadium 24 race 1 racelist.*HTTP 503.*otherwise the page is fetched again/,
        ),
        context: { ...PAST_CONTEXT, status: 503 },
      },
    ]);
  });

  it('does not warn about a page that would not be archived anyway', async () => {
    const { fetcher, logger } = setUp({
      httpClient: new FakeHttpClient(() => ({ status: 503, body: PAGE })),
    });

    await fetcher.fetch(TODAY);

    expect(logger.records).toEqual([]);
  });

  it('returns the page and warns when it cannot be archived', async () => {
    const error = new PageArchiveError('disk full');
    const { fetcher, logger } = setUp({ archive: brokenArchive({ put: () => fail(error) }) });

    expect((await fetcher.fetch(PAST)).text('p')).toBe('出走表');
    expect(logger.records).toEqual([
      { message: expect.stringContaining('disk full'), context: { ...PAST_CONTEXT, error } },
    ]);
  });

  it.each([
    ['cannot be archived', 200, () => fail(new PageArchiveError('disk full'))],
    ['is not HTTP 200', 503, async () => {}],
  ])('does not promise another fetch when a refreshed page %s', async (_, status, put) => {
    const { fetcher, logger } = setUp({
      archive: brokenArchive({ get: async () => OLD_PAGE, put }),
      httpClient: new FakeHttpClient(() => ({ status, body: PAGE })),
    });

    await fetcher.fetch(PAST, true);

    expect(logger.records).toHaveLength(1);
    expect(logger.records[0]?.message).toContain('still served');
    expect(logger.records[0]?.message).not.toContain('fetched again');
  });

  it('fetches the page and warns when the archived one cannot be read', async () => {
    const { fetcher, logger, rateLimiter } = setUp({
      archive: brokenArchive({ get: () => fail(new PageArchiveError('corrupt')) }),
    });

    expect((await fetcher.fetch(PAST)).text('p')).toBe('出走表');
    expect(rateLimiter.calls).toBe(1);
    expect(logger.records[0]?.message).toContain('corrupt');
  });

  it('lets any other error of an archive through', async () => {
    const bug = new TypeError('bug');

    await expect(
      setUp({ archive: brokenArchive({ get: () => fail(bug) }) }).fetcher.fetch(PAST),
    ).rejects.toBe(bug);
    await expect(
      setUp({ archive: brokenArchive({ put: () => fail(bug) }) }).fetcher.fetch(PAST),
    ).rejects.toBe(bug);
  });
});

describe('PageKey', () => {
  it('builds the URLs of boatrace.jp', () => {
    expect(PageKey.forStadiumIndex('2017-03-31').url).toBe(
      'https://www.boatrace.jp/owpc/pc/race/index?hd=20170331',
    );
    expect(
      PageKey.forRace('odds3t', { date: '2019-10-14', stadiumNumber: 2, raceNumber: 1 }).url,
    ).toBe('https://www.boatrace.jp/owpc/pc/race/odds3t?hd=20191014&jcd=02&rno=1');
  });
});
