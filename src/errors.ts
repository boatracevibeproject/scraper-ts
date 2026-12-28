/**
 * The page could not be had from boatrace.jp: the request failed, or what came
 * back is not a regular page. This is the only error a {@link RetryPolicy}
 * tries again.
 */
export class PageFetchError extends Error {
  override readonly name = 'PageFetchError';
}

/**
 * The archive could not be set up, read or written. It is deliberately not a
 * {@link PageFetchError}, because fetching again does not mend a broken archive.
 */
export class PageArchiveError extends Error {
  override readonly name = 'PageArchiveError';
}
