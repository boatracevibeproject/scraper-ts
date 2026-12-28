export interface HttpResponse {
  readonly status: number;
  /** The body after any content encoding has been undone. */
  readonly body: Uint8Array;
}

export interface HttpClient {
  /**
   * Resolves for any status. A rejection means that no response was had, and
   * the page is then tried again.
   */
  get(url: string): Promise<HttpResponse>;
}
