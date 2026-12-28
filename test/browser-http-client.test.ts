import { once } from 'node:events';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { brotliCompressSync, deflateSync, gzipSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { BrowserHttpClient, chromeMajorVersion } from '../src/http/browser-http-client.js';

const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) {
    cleanup();
  }
});

async function serve(
  handler: (request: IncomingMessage, response: ServerResponse) => void,
): Promise<string> {
  const server = createServer(handler).listen(0, '127.0.0.1');
  cleanups.push(() => {
    server.close();
    server.closeAllConnections();
  });
  await once(server, 'listening');

  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
}

describe('BrowserHttpClient', () => {
  it('sends the headers of a browser, Sec-Fetch-Mode included', async () => {
    let request: IncomingMessage | undefined;
    const url = await serve((received, response) => {
      request = received;
      response.end();
    });

    await new BrowserHttpClient().get(url);

    const major = chromeMajorVersion();
    expect(request?.headers).toMatchObject({
      'user-agent': expect.stringContaining(`Chrome/${major}.0.0.0`),
      'sec-ch-ua': expect.stringContaining(`"Google Chrome";v="${major}"`),
      'sec-ch-ua-mobile': '?0',
      'sec-ch-ua-platform': '"Windows"',
      'sec-fetch-site': 'none',
      'sec-fetch-mode': 'navigate',
      'sec-fetch-user': '?1',
      'sec-fetch-dest': 'document',
      'accept-language': expect.stringContaining('ja'),
    });
  });

  it('lets a header be replaced in any case, and another be added', async () => {
    let request: IncomingMessage | undefined;
    const url = await serve((received, response) => {
      request = received;
      response.end();
    });

    await new BrowserHttpClient({ headers: { 'user-agent': 'custom', 'X-Extra': '1' } }).get(url);

    expect(request?.headers).toMatchObject({ 'user-agent': 'custom', 'x-extra': '1' });
    expect(request?.rawHeaders.filter((name) => name.toLowerCase() === 'user-agent')).toHaveLength(
      1,
    );
  });

  it('never sends a cookie back', async () => {
    const cookies: unknown[] = [];
    const url = await serve((request, response) => {
      cookies.push(request.headers.cookie);
      response.setHeader('Set-Cookie', 'session=abc; Path=/').end();
    });
    const client = new BrowserHttpClient();

    await client.get(url);
    await client.get(url);

    expect(cookies).toEqual([undefined, undefined]);
  });

  it.each([
    ['gzip', gzipSync],
    ['deflate', deflateSync],
    ['br', brotliCompressSync],
    ['identity', Buffer.from],
  ])('undoes the content encoding %s', async (encoding, encode) => {
    const url = await serve((_, response) => {
      response.setHeader('Content-Encoding', encoding).end(encode(Buffer.from('出走表')));
    });

    const { body } = await new BrowserHttpClient().get(url);

    expect(Buffer.from(body).toString()).toBe('出走表');
  });

  it('resolves for any status', async () => {
    const url = await serve((_, response) => {
      response.writeHead(503).end('closed');
    });

    expect((await new BrowserHttpClient().get(url)).status).toBe(503);
  });

  it.each([
    ['before the response', () => {}],
    [
      'in the middle of the body',
      (_: IncomingMessage, response: ServerResponse) => {
        response.write('half');
      },
    ],
  ])('rejects when time runs out %s', async (_, handler) => {
    const url = await serve(handler);

    await expect(new BrowserHttpClient({ timeoutMs: 50 }).get(url)).rejects.toThrow(
      'No complete response within 50 ms.',
    );
  });

  it('rejects when the connection breaks', async () => {
    const url = await serve((request) => {
      request.socket.destroy();
    });

    await expect(new BrowserHttpClient().get(url)).rejects.toThrow();
  });

  it('refuses a timeout that is not a positive number', () => {
    expect(() => new BrowserHttpClient({ timeoutMs: 0 })).toThrow(RangeError);
  });
});

describe('chromeMajorVersion', () => {
  const on = (day: string) => chromeMajorVersion(new Date(day));

  it('goes up by one every two weeks', () => {
    expect(on('2026-09-08')).toBe(155);
    expect(on('2026-09-21')).toBe(155);
    expect(on('2026-09-22')).toBe(156);
    expect(on('2027-09-08')).toBe(181);
  });

  it('never goes back before the day it starts from', () => {
    expect(on('2020-01-01')).toBe(155);
  });

  // From https://chromiumdash.appspot.com/schedule, holidays included.
  it.each([
    [153, '2026-09-08'],
    [156, '2026-10-20'],
    [159, '2026-12-08'],
    [160, '2027-01-05'],
    [165, '2027-03-16'],
    [170, '2027-05-25'],
  ])('is ahead of Chrome %d on the day it is released, but not by much', (stable, day) => {
    expect(on(day)).toBeGreaterThan(stable);
    expect(on(day)).toBeLessThanOrEqual(stable + 4);
  });
});
