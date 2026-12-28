/** The pages of a single race. The name is both the last part of the URL path and the file name. */
export type RacePageName =
  'racelist' | 'beforeinfo' | 'raceresult' | 'odds3t' | 'odds3f' | 'odds2tf' | 'oddsk' | 'oddstf';

export type PageName = 'index' | RacePageName;

/** Which race a page is about. */
export interface Race {
  /** `YYYY-MM-DD` */
  readonly date: string;
  readonly stadiumNumber: number;
  readonly raceNumber: number;
}

const BASE_URL = 'https://www.boatrace.jp/owpc/pc/race';

/**
 * Identifies one boatrace.jp page: a date, a page name and, unless it is the
 * list of the stadiums open on a day, the stadium and race number.
 */
export class PageKey {
  readonly page: PageName;
  /** `YYYY-MM-DD` */
  readonly date: string;
  readonly stadiumNumber: number | null;
  readonly raceNumber: number | null;

  private constructor(
    page: PageName,
    date: string,
    stadiumNumber: number | null,
    raceNumber: number | null,
  ) {
    this.page = page;
    this.date = date;
    this.stadiumNumber = stadiumNumber;
    this.raceNumber = raceNumber;
  }

  static forStadiumIndex(date: string): PageKey {
    return new PageKey('index', date, null, null);
  }

  static forRace(page: RacePageName, { date, stadiumNumber, raceNumber }: Race): PageKey {
    return new PageKey(page, date, stadiumNumber, raceNumber);
  }

  get url(): string {
    const url = `${BASE_URL}/${this.page}?hd=${this.date.replaceAll('-', '')}`;

    return this.stadiumNumber === null
      ? url
      : `${url}&jcd=${String(this.stadiumNumber).padStart(2, '0')}&rno=${this.raceNumber}`;
  }

  /** For log and error messages: `2017-03-31 stadium 24 race 1 raceresult`. */
  toString(): string {
    return this.stadiumNumber === null
      ? `${this.date} ${this.page}`
      : `${this.date} stadium ${this.stadiumNumber} race ${this.raceNumber} ${this.page}`;
  }
}
