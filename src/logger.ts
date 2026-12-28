/** Where warnings go. `console` fits as it is. */
export interface Logger {
  warn(message: string, context: Readonly<Record<string, unknown>>): void;
}
