import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FilesystemPageArchive } from '../src/archive/filesystem-page-archive.js';
import { PageKey } from '../src/archive/page-key.js';
import { PageArchiveError } from '../src/errors.js';
import { bytes, fixture } from './helpers.js';

const KEY = PageKey.forRace('racelist', { date: '2026-12-14', stadiumNumber: 24, raceNumber: 1 });

const isWindows = process.platform === 'win32';

let workspace: string;
let root: string;

beforeEach(() => {
  workspace = mkdtempSync(join(tmpdir(), 'scraper-ts-test-'));
  root = join(workspace, 'archive');
});

afterEach(() => {
  rmSync(workspace, { recursive: true, force: true });
});

describe('FilesystemPageArchive', () => {
  it('lays pages out as the PHP version does', () => {
    const archive = new FilesystemPageArchive(root);

    expect(archive.pathFor(KEY)).toBe(
      join(root, '2026', '12', '14', '24', '01', 'racelist.html.gz'),
    );
    expect(archive.pathFor(PageKey.forStadiumIndex('2026-12-14'))).toBe(
      join(root, '2026', '12', '14', 'index.html.gz'),
    );
  });

  it('returns null for a page that was never stored', async () => {
    expect(await new FilesystemPageArchive(root).get(KEY)).toBeNull();
  });

  it('returns the stored bytes unchanged, whatever they are', async () => {
    const archive = new FilesystemPageArchive(root);

    for (const html of [
      fixture('racelist-20170331-24-1.html'),
      Uint8Array.of(0xef, 0xbb, 0xbf, 0xff),
    ]) {
      await archive.put(KEY, html);

      expect(Buffer.from((await archive.get(KEY)) ?? []).equals(html)).toBe(true);
    }
  });

  it('stores plain gzip and leaves nothing else behind', async () => {
    const archive = new FilesystemPageArchive(root);
    await archive.put(KEY, bytes('<html>前</html>'));
    await archive.put(KEY, bytes('<html>出走表</html>'));

    expect(gunzipSync(readFileSync(archive.pathFor(KEY))).toString()).toBe('<html>出走表</html>');
    expect(readdirSync(dirname(archive.pathFor(KEY)))).toEqual(['racelist.html.gz']);
  });

  it('refuses a root that is empty or cannot be created', () => {
    const file = join(workspace, 'file');
    writeFileSync(file, '');

    expect(() => new FilesystemPageArchive('')).toThrow(PageArchiveError);
    expect(() => new FilesystemPageArchive(join(file, 'archive'))).toThrow(PageArchiveError);
  });

  it('rejects when a page cannot be written', async () => {
    const archive = new FilesystemPageArchive(root);
    writeFileSync(join(root, '2026'), '');

    await expect(archive.put(KEY, bytes(''))).rejects.toThrow(PageArchiveError);
  });

  it('removes the temporary file when the page cannot be moved into place', async () => {
    const archive = new FilesystemPageArchive(root);
    mkdirSync(archive.pathFor(KEY), { recursive: true });

    await expect(archive.put(KEY, bytes(''))).rejects.toThrow(PageArchiveError);
    expect(readdirSync(dirname(archive.pathFor(KEY)))).toEqual(['racelist.html.gz']);
  });

  it('rejects when a stored page is not gzip or not a file', async () => {
    const archive = new FilesystemPageArchive(root);
    const path = archive.pathFor(KEY);

    mkdirSync(path, { recursive: true });
    await expect(archive.get(KEY)).rejects.toThrow(PageArchiveError);

    rmSync(path, { recursive: true });
    writeFileSync(path, 'not gzip');
    await expect(archive.get(KEY)).rejects.toThrow(PageArchiveError);
  });

  it.skipIf(isWindows)('replaces a link at the page path without writing through it', async () => {
    const archive = new FilesystemPageArchive(root);
    const outside = join(workspace, 'outside');
    writeFileSync(outside, 'outside');
    mkdirSync(dirname(archive.pathFor(KEY)), { recursive: true });
    symlinkSync(outside, archive.pathFor(KEY));

    await archive.put(KEY, bytes('<html></html>'));

    expect(readFileSync(outside, 'utf8')).toBe('outside');
  });
});

describe('FilesystemPageArchive.inTemporaryDirectory', () => {
  it.runIf(isWindows)('uses a plain folder where the directory is not shared', () => {
    expect(FilesystemPageArchive.inTemporaryDirectory(workspace).pathFor(KEY)).toContain(
      join(workspace, 'bvp-scraper-archive', '2026'),
    );
  });

  describe.skipIf(isWindows)('where all users share the directory', () => {
    const folder = () => join(workspace, `bvp-scraper-archive-${process.getuid?.()}`);

    it('keeps to a folder only the user can enter, and takes it again', () => {
      FilesystemPageArchive.inTemporaryDirectory(workspace);

      expect(statSync(folder()).mode & 0o777).toBe(0o700);
      expect(() => FilesystemPageArchive.inTemporaryDirectory(workspace)).not.toThrow();
    });

    it('refuses a folder others can write to', () => {
      mkdirSync(folder());
      chmodSync(folder(), 0o777);

      expect(() => FilesystemPageArchive.inTemporaryDirectory(workspace)).toThrow(
        /Other users can write/,
      );
    });

    it('refuses a link', () => {
      mkdirSync(root, { mode: 0o700 });
      symlinkSync(root, folder());

      expect(() => FilesystemPageArchive.inTemporaryDirectory(workspace)).toThrow(/is a link/);
    });
  });
});
