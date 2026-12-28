import type { PageArchive } from './page-archive.js';

/** Stores nothing and finds nothing. */
export class NullPageArchive implements PageArchive {
  async get(): Promise<null> {
    return null;
  }

  async put(): Promise<void> {}
}
