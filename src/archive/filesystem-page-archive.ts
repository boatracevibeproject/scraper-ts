import { randomBytes } from 'node:crypto';
import { accessSync, constants, lstatSync, mkdirSync } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import { PageArchiveError } from '../errors.js';
import type { PageArchive } from './page-archive.js';
import type { PageKey } from './page-key.js';

const compress = promisify<Uint8Array, Buffer>(gzip);
const decompress = promisify<Uint8Array, Buffer>(gunzip);

/**
 * Stores each page as gzip at `{root}/YYYY/MM/DD/index.html.gz` or
 * `{root}/YYYY/MM/DD/{stadium}/{race}/{page}.html.gz`, the numbers padded to
 * two digits. The PHP version uses the same layout, so the two can share a root.
 */
export class FilesystemPageArchive implements PageArchive {
  readonly #rootDirectory: string;

  /**
   * Creates the root when it is missing.
   *
   * @throws {PageArchiveError} when the root cannot be created or written to
   */
  constructor(rootDirectory: string) {
    if (rootDirectory === '') {
      throw new PageArchiveError('The archive root directory must not be empty.');
    }

    this.#rootDirectory = resolve(rootDirectory);

    try {
      mkdirSync(this.#rootDirectory, { recursive: true });
      accessSync(this.#rootDirectory, constants.W_OK);
    } catch (cause) {
      throw new PageArchiveError(
        `Cannot create or write to the archive root directory: ${this.#rootDirectory}`,
        { cause },
      );
    }
  }

  /**
   * The archive a scraper uses when none is given: a folder of the current
   * user's own under the temporary directory. On Unix every user shares that
   * directory, and whoever controls the folder controls the pages the scraper
   * returns, so the folder is named after the user, created for the user alone,
   * and refused when it is a link, belongs to someone else or others can write
   * to it.
   *
   * @throws {PageArchiveError}
   */
  static inTemporaryDirectory(temporaryDirectory: string = tmpdir()): FilesystemPageArchive {
    const userId = process.getuid?.();

    // Windows has no user ids, and gives each user a temporary directory of their own.
    if (userId === undefined) {
      return new FilesystemPageArchive(join(temporaryDirectory, 'bvp-scraper-archive'));
    }

    const rootDirectory = join(temporaryDirectory, `bvp-scraper-archive-${userId}`);
    refuseUnlessPrivate(rootDirectory, userId);

    return new FilesystemPageArchive(rootDirectory);
  }

  /** Where the page is, or would be, stored. */
  pathFor(key: PageKey): string {
    const directory = join(this.#rootDirectory, ...key.date.split('-'));
    const fileName = `${key.page}.html.gz`;

    return key.stadiumNumber === null
      ? join(directory, fileName)
      : join(directory, twoDigits(key.stadiumNumber), twoDigits(key.raceNumber), fileName);
  }

  async get(key: PageKey): Promise<Uint8Array | null> {
    const path = this.pathFor(key);

    let compressed: Uint8Array;
    try {
      compressed = await readFile(path);
    } catch (cause) {
      if (hasCode(cause, 'ENOENT')) {
        return null;
      }

      throw new PageArchiveError(`Cannot read the archived page: ${path}`, { cause });
    }

    try {
      return await decompress(compressed);
    } catch (cause) {
      throw new PageArchiveError(`The archived page is not valid gzip: ${path}`, { cause });
    }
  }

  async put(key: PageKey, html: Uint8Array): Promise<void> {
    const path = this.pathFor(key);
    const directory = dirname(path);
    const temporaryPath = join(directory, `.tmp-${randomBytes(8).toString('hex')}`);

    // Written next to the page and moved into place, so that a reader never
    // sees half a page and a link at the path is replaced, not written through.
    try {
      const compressed = await compress(html);

      await mkdir(directory, { recursive: true });
      await writeFile(temporaryPath, compressed, { flag: 'wx' });
      await rename(temporaryPath, path);
    } catch (cause) {
      await rm(temporaryPath, { force: true }).catch(() => {});

      throw new PageArchiveError(`Cannot write the archived page: ${path}`, { cause });
    }
  }
}

function refuseUnlessPrivate(directory: string, userId: number): void {
  try {
    mkdirSync(directory, { mode: 0o700 });
  } catch (cause) {
    // Someone may have made it first. Whether it can be trusted is checked below.
    if (!hasCode(cause, 'EEXIST')) {
      throw new PageArchiveError(`Cannot create the archive root directory: ${directory}`, {
        cause,
      });
    }
  }

  const stats = lstatSync(directory);

  if (!stats.isDirectory()) {
    throw new PageArchiveError(
      `The archive root directory is a link or not a directory: ${directory}`,
    );
  }

  if (stats.uid !== userId) {
    throw new PageArchiveError(`The archive root directory belongs to another user: ${directory}`);
  }

  if ((stats.mode & 0o022) !== 0) {
    throw new PageArchiveError(`Other users can write to the archive root directory: ${directory}`);
  }
}

function hasCode(error: unknown, code: string): boolean {
  return error instanceof Error && 'code' in error && error.code === code;
}

function twoDigits(number: number | null): string {
  return String(number).padStart(2, '0');
}
