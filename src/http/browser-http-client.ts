import http from 'node:http';
import https from 'node:https';
import { buffer } from 'node:stream/consumers';
import { promisify } from 'node:util';
import { brotliDecompress, gunzip, inflate } from 'node:zlib';
import type { HttpClient, HttpResponse } from './http-client.js';

const DECODERS: Readonly<Record<string, (body: Buffer) => Promise<Buffer>>> = {
  gzip: promisify<Buffer, Buffer>(gunzip),
  deflate: promisify<Buffer, Buffer>(inflate),
  br: promisify<Buffer, Buffer>(brotliDecompress),
};

/** The day Chrome 153, the first of the two-week release cycle, reached stable. */
const ANCHOR_AT = Date.UTC(2026, 8, 8);
const ANCHOR_MAJOR = 153;

/**
 * Chrome ships a stable major every two weeks since Chrome 153. The real
 * calendar skips a release or so around the holidays, which this ignores: it
 * only adds to the lead. If the cadence is ever shortened again, this has to
 * follow, or the claimed version falls behind a little more with every release.
 *
 * @see https://developer.chrome.com/blog/chrome-two-week-start
 */
const RELEASE_INTERVAL_MS = 14 * 24 * 60 * 60 * 1000;

/** How far ahead of the extrapolation to claim to be. */
const LEAD_MAJORS = 2;

/**
 * The Chrome major version {@link BrowserHttpClient} claims to be.
 *
 * It is derived from the calendar rather than pinned, because a pinned version
 * ages into a cliff. boatrace.jp sits behind Akamai, which holds requests from
 * an out-of-date Chrome for 8 to 10 seconds before it answers them. Measured on
 * 2026-08-07, when 151 was stable, 145 was held and 146 was not, so the floor
 * follows Chrome's calendar. Claiming too much was free: even 300 was answered
 * at once. One major too low costs about 9 seconds on every request, so this
 * does not try to be accurate, only never to be behind.
 *
 * The lead is kept small all the same, since a rule against versions far in the
 * future could be added any day. If the delay comes back for another reason,
 * the calendar will not help: look at `server-timing: edge; dur` in the
 * response.
 */
export function chromeMajorVersion(now: Date = new Date()): number {
  // A clock behind the anchor must not walk the version backwards.
  const elapsed = Math.max(0, now.getTime() - ANCHOR_AT);

  return ANCHOR_MAJOR + Math.floor(elapsed / RELEASE_INTERVAL_MS) + LEAD_MAJORS;
}

export interface BrowserHttpClientOptions {
  /** Added to the headers of a browser. One of the same name, in any case, replaces it. */
  readonly headers?: Readonly<Record<string, string>>;
  /** How long one request may take, from connecting to the end of the body. 30000 by default. */
  readonly timeoutMs?: number;
  /** For a proxy or other connection settings. */
  readonly agent?: https.Agent;
}

/**
 * Asks for pages with the headers a desktop Chrome sends.
 *
 * The `Sec-*` headers are not decoration: without them a request is held for as
 * long as one from an out-of-date Chrome. That is also why this is not built on
 * `fetch()`, which sets `Sec-Fetch-Mode` to `cors` whatever it is given.
 *
 * Cookies are never kept, on purpose: boatrace.jp throttles harder when it sees
 * a session return. Redirects are not followed, since no page this library asks
 * for redirects while it is served normally.
 */
export class BrowserHttpClient implements HttpClient {
  readonly #headers: Readonly<Record<string, string>>;
  readonly #timeoutMs: number;
  readonly #agent: https.Agent | undefined;

  /**
   * @throws {RangeError}
   */
  constructor({ headers = {}, timeoutMs = 30_000, agent }: BrowserHttpClientOptions = {}) {
    if (!Number.isInteger(timeoutMs) || timeoutMs < 1) {
      throw new RangeError('timeoutMs must be an integer of 1 or greater.');
    }

    this.#headers = headers;
    this.#timeoutMs = timeoutMs;
    this.#agent = agent;
  }

  async get(url: string): Promise<HttpResponse> {
    const signal = AbortSignal.timeout(this.#timeoutMs);

    try {
      const response = await this.#request(url, signal);
      const body = await buffer(response);
      const decode = DECODERS[response.headers['content-encoding'] ?? ''];

      return {
        status: response.statusCode ?? 0,
        body: decode === undefined ? body : await decode(body),
      };
    } catch (error) {
      throw signal.aborted
        ? new Error(`No complete response within ${this.#timeoutMs} ms.`, { cause: error })
        : error;
    }
  }

  #request(url: string, signal: AbortSignal): Promise<http.IncomingMessage> {
    return new Promise((resolve, reject) => {
      const { get } = url.startsWith('http:') ? http : https;

      get(url, {
        agent: this.#agent,
        headers: overrideHeaders(browserHeaders(), this.#headers),
        signal,
      })
        .once('response', resolve)
        .once('error', reject);
    });
  }
}

function browserHeaders(): Record<string, string> {
  const major = chromeMajorVersion();

  return {
    Connection: 'keep-alive',
    'Cache-Control': 'max-age=0',
    'sec-ch-ua': `"Google Chrome";v="${major}", "Chromium";v="${major}", "Not)A;Brand";v="24"`,
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'Upgrade-Insecure-Requests': '1',
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
      `(KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`,
    Accept:
      'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,' +
      'image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-User': '?1',
    'Sec-Fetch-Dest': 'document',
    'Accept-Encoding': 'gzip, deflate, br',
    'Accept-Language': 'ja,en-US;q=0.9,en;q=0.8',
    Priority: 'u=0, i',
  };
}

function overrideHeaders(
  defaults: Readonly<Record<string, string>>,
  overrides: Readonly<Record<string, string>>,
): Record<string, string> {
  const overridden = new Set(Object.keys(overrides).map((name) => name.toLowerCase()));
  const kept = Object.entries(defaults).filter(([name]) => !overridden.has(name.toLowerCase()));

  return { ...Object.fromEntries(kept), ...overrides };
}
