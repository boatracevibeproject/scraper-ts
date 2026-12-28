import { readFileSync } from 'node:fs';
import {
  type DefaultTreeAdapterTypes,
  defaultTreeAdapter,
  parse,
  parseFragment,
  serialize,
} from 'parse5';
import { expect } from 'vitest';
import type { PageArchive } from '../src/archive/page-archive.js';
import type { PageKey } from '../src/archive/page-key.js';
import type { HttpClient, HttpResponse } from '../src/http/http-client.js';
import type { Logger } from '../src/logger.js';
import type { RateLimiter } from '../src/rate-limiting/rate-limiter.js';

type Element = DefaultTreeAdapterTypes.Element;
type ParentNode = DefaultTreeAdapterTypes.ParentNode;

/** What boatrace.jp shows on a template of its own while it is closed. */
export const MAINTENANCE_PAGE: Uint8Array = bytes(
  '<html><body>ただいまメンテナンス中です</body></html>',
);

export function bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

/** A page as boatrace.jp served it. */
export function fixture(name: string): Uint8Array {
  return readFileSync(new URL(`fixtures/${name}`, import.meta.url));
}

/**
 * The page with one more list as its third block, which the parsing allows for.
 * None of the saved pages has it, so it is put there by hand.
 */
export function withExtraBlock(html: Uint8Array): Uint8Array {
  const document = parse(new TextDecoder().decode(html));
  const divs = (parent: ParentNode) => childElements(parent, 'div');

  let blocks: ParentNode = document;
  for (const tagName of ['html', 'body', 'main', 'div', 'div', 'div']) {
    blocks = childElements(blocks, tagName)[0] ?? expect.fail(`The page has no ${tagName}.`);
  }
  blocks = divs(blocks)[1] ?? expect.fail('The page has no blocks.');

  const third = divs(blocks)[2] ?? expect.fail('The page has no third block.');
  const [extra] = parseFragment('<div><ul><li>お知らせ</li></ul></div>').childNodes;
  defaultTreeAdapter.insertBefore(blocks, extra as Element, third);

  return bytes(serialize(document));
}

function childElements(parent: ParentNode, tagName: string): Element[] {
  return parent.childNodes.filter(
    (node): node is Element => defaultTreeAdapter.isElementNode(node) && node.tagName === tagName,
  );
}

/** What the PHP version, bvp/scraper 13, returns for the fixture of that name. */
export function expected(name: string): unknown {
  return JSON.parse(readFileSync(new URL(`expected/${name}.json`, import.meta.url), 'utf8'));
}

/** `raceresult-20170331-24-1.html` for the result of race 1 at stadium 24 on that day. */
export function fixtureNameFor(url: string): string {
  const { pathname, searchParams } = new URL(url);

  return `${[pathname.split('/').at(-1), ...searchParams.values()].join('-')}.html`;
}

/**
 * Serves the saved pages in place of the live site, and remembers which ones
 * were asked for. A test may answer some of the requests itself.
 */
export class FakeHttpClient implements HttpClient {
  readonly requestedPages: string[] = [];
  readonly #respond: (url: string) => Partial<HttpResponse> | undefined;

  constructor(respond: (url: string) => Partial<HttpResponse> | undefined = () => undefined) {
    this.#respond = respond;
  }

  async get(url: string): Promise<HttpResponse> {
    this.requestedPages.push(fixtureNameFor(url).replace('.html', ''));

    const response = this.#respond(url);

    return {
      status: response?.status ?? 200,
      body: response?.body ?? fixture(fixtureNameFor(url)),
    };
  }
}

/** Counts the requests that were let through, without making them wait. */
export class SpyRateLimiter implements RateLimiter {
  calls = 0;

  async throttle(): Promise<void> {
    this.calls++;
  }
}

export class SpyLogger implements Logger {
  readonly records: { message: string; context: Readonly<Record<string, unknown>> }[] = [];

  warn(message: string, context: Readonly<Record<string, unknown>>): void {
    this.records.push({ message, context });
  }
}

export class InMemoryPageArchive implements PageArchive {
  readonly #pages = new Map<string, Uint8Array>();

  async get(key: PageKey): Promise<Uint8Array | null> {
    return this.#pages.get(String(key)) ?? null;
  }

  async put(key: PageKey, html: Uint8Array): Promise<void> {
    this.#pages.set(String(key), html);
  }
}
