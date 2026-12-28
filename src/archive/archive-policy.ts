import { japaneseDay } from '../race-date.js';
import type { PageKey } from './page-key.js';

export interface ArchivePolicy {
  /** Decides whether the page is settled enough to be kept in the archive. */
  isArchivable(key: PageKey): boolean;
}

/**
 * Pages of a day before today, on the Japanese calendar, are final. Pages of
 * today and later can still change, so they are never archived.
 */
export class DateBasedArchivePolicy implements ArchivePolicy {
  isArchivable(key: PageKey): boolean {
    return key.date < japaneseDay();
  }
}
