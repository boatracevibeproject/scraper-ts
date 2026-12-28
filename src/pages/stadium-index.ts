import { numberByName, STADIUMS, type StadiumNumber } from '../codes.js';
import type { PageDocument } from '../page-document.js';

/** The names of the stadiums open on a day, by stadium number. */
export type OpenStadiums = Partial<Record<StadiumNumber, string>>;

export function parseStadiumIndex(page: PageDocument): OpenStadiums {
  const stadiums: OpenStadiums = {};

  for (const label of page.imageLabels('table1', ['is-arrow1', 'is-fBold', 'is-fs15'])) {
    const name = label.replaceAll('>', '');
    const number = numberByName(STADIUMS, name);

    if (number !== null) {
      stadiums[number] = name;
    }
  }

  return stadiums;
}
