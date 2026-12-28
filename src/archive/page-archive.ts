import type { PageKey } from './page-key.js';

/**
 * Keeps response bodies byte for byte. Failures are reported by rejecting with
 * a {@link PageArchiveError}; the scrape then goes on without the archive.
 */
export interface PageArchive {
  /** Resolves with null for a page that was never stored. */
  get(key: PageKey): Promise<Uint8Array | null>;
  put(key: PageKey, html: Uint8Array): Promise<void>;
}
