import { PageArchiveError, PageFetchError } from '../errors.js';
import type { HttpClient, HttpResponse } from '../http/http-client.js';
import type { Logger } from '../logger.js';
import { PageDocument } from '../page-document.js';
import type { RateLimiter } from '../rate-limiting/rate-limiter.js';
import type { RetryPolicy } from '../retry/retry-policy.js';
import type { ArchivePolicy } from './archive-policy.js';
import type { PageArchive } from './page-archive.js';
import type { PageKey } from './page-key.js';

export interface PageFetcherDependencies {
  readonly httpClient: HttpClient;
  readonly rateLimiter: RateLimiter;
  readonly archive: PageArchive;
  readonly archivePolicy: ArchivePolicy;
  readonly retryPolicy: RetryPolicy;
  readonly logger: Logger | null;
}

/**
 * Hands out a page from the archive when it was saved before, and otherwise
 * waits its turn, fetches it from boatrace.jp and saves it for next time. Only
 * the pages the policy calls settled are read from or written to the archive.
 * A failed fetch is retried here, page by page, so that a scrape spread over
 * several pages never fetches again the ones it already has.
 */
export class PageFetcher {
  readonly #dependencies: PageFetcherDependencies;

  constructor(dependencies: PageFetcherDependencies) {
    this.#dependencies = dependencies;
  }

  /**
   * A response that is a regular page but not HTTP 200 is returned as it is,
   * but not saved, and a warning is logged.
   *
   * @throws {PageFetchError} once the attempts are used up; nothing is saved then
   */
  async fetch(key: PageKey, forceRefresh = false): Promise<PageDocument> {
    const { archivePolicy, retryPolicy } = this.#dependencies;
    const archivable = archivePolicy.isArchivable(key);

    if (archivable && !forceRefresh) {
      const html = await this.#read(key);

      if (html !== null) {
        return new PageDocument(html);
      }
    }

    const { response, document } = await retryPolicy.run(() => this.#request(key));

    if (archivable) {
      await this.#save(key, response, forceRefresh);
    }

    return document;
  }

  /**
   * Makes one attempt at the page. A maintenance or error page would parse into
   * a result with every value missing, and for a past date that would then be
   * archived for good, so it is turned into an error here.
   */
  async #request(key: PageKey): Promise<{ response: HttpResponse; document: PageDocument }> {
    const { httpClient, rateLimiter } = this.#dependencies;

    await rateLimiter.throttle();

    let response: HttpResponse;
    try {
      response = await httpClient.get(key.url);
    } catch (cause) {
      throw new PageFetchError(`Could not fetch ${key.url}: ${messageOf(cause)}`, { cause });
    }

    const document = new PageDocument(response.body);

    if (!document.hasContainer) {
      throw new PageFetchError(
        `Unexpected page structure for ${key.url} (HTTP ${response.status}); ` +
          'boatrace.jp may be under maintenance or returned an error page.',
      );
    }

    return { response, document };
  }

  async #read(key: PageKey): Promise<Uint8Array | null> {
    try {
      return await this.#dependencies.archive.get(key);
    } catch (error) {
      if (!(error instanceof PageArchiveError)) {
        throw error;
      }

      this.#warn(
        `Could not read the archived page (${key}); fetching it again: ${error.message}`,
        key,
        { error },
      );

      return null;
    }
  }

  async #save(key: PageKey, { status, body }: HttpResponse, forceRefresh: boolean): Promise<void> {
    // After a refresh, an earlier copy may be left in the archive and later
    // calls read that one, so the warning must not promise another fetch.
    const consequence = forceRefresh
      ? 'any copy archived before is kept and still served, so use forceRefresh again later'
      : 'next time an earlier copy is served if one can be read, otherwise the page is fetched again';

    if (status !== 200) {
      this.#warn(
        `Did not archive the page (${key}) because the response was HTTP ${status}; ${consequence}.`,
        key,
        { status },
      );

      return;
    }

    try {
      await this.#dependencies.archive.put(key, body);
    } catch (error) {
      if (!(error instanceof PageArchiveError)) {
        throw error;
      }

      this.#warn(`Could not archive the page (${key}); ${consequence}: ${error.message}`, key, {
        error,
      });
    }
  }

  #warn(message: string, key: PageKey, details: Readonly<Record<string, unknown>>): void {
    const { date, page, stadiumNumber, raceNumber } = key;

    this.#dependencies.logger?.warn(message, {
      date,
      page,
      stadiumNumber,
      raceNumber,
      ...details,
    });
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
