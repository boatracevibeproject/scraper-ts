import { expect, it } from 'vitest';
import {
  BOAT_NUMBERS,
  type BoatNumber,
  NullPageArchive,
  type Odds,
  type Preview,
  type Program,
  type Result,
  Scraper,
} from '../../src/index.js';

/** Enough to ride out a cancelled meeting or two, few enough to be done within a minute. */
const MAX_STADIUMS = 3;

/**
 * The only test that talks to boatrace.jp. The others read saved pages, which
 * shows that the parsing has not changed but not whether the site has, and a
 * scraper that quietly returns nulls after a redesign is what this one is for.
 *
 * It asks for yesterday's races, whose pages are final. A single stadium can
 * always have been cancelled for weather, so it goes on until one comes back
 * whole. A change of the site shows in the same problems at every stadium.
 */
it("still reads yesterday's races whole", async () => {
  // With an archive, a second run would pass without asking the site.
  const scraper = new Scraper({ archive: new NullPageArchive() });

  const stadiums = Object.entries(await scraper.scrapeStadium('yesterday'));
  expect(stadiums, 'No stadium was listed as open yesterday.').not.toHaveLength(0);

  const reports: string[] = [];

  for (const [stadiumNumber, name] of stadiums.slice(0, MAX_STADIUMS)) {
    const problems = await findProblems(scraper, Number(stadiumNumber));

    if (problems.length === 0) {
      return;
    }

    reports.push(`${name}: ${problems.join('; ')}`);
  }

  expect.fail(
    `No stadium returned a whole race 1, so boatrace.jp may have changed.\n${reports.join('\n')}`,
  );
});

async function findProblems(scraper: Scraper, stadiumNumber: number): Promise<string[]> {
  let program: Program;
  let preview: Preview;
  let result: Result;
  let odds: Odds;

  try {
    program = await scraper.scrapeProgram('yesterday', stadiumNumber, 1);
    preview = await scraper.scrapePreview('yesterday', stadiumNumber, 1);
    result = await scraper.scrapeResult('yesterday', stadiumNumber, 1);
    odds = await scraper.scrapeOdds('yesterday', stadiumNumber, 1);
  } catch (error) {
    return [String(error)];
  }

  const everyBoat = (isRead: (boat: BoatNumber) => boolean) => BOAT_NUMBERS.every(isRead);

  const checks: [problem: string, isFine: boolean][] = [
    ['the program has no title', program.title !== null],
    ['the program has no closing time', program.closed_at !== null],
    [
      'the program is missing a racer name or win rate',
      everyBoat(
        (boat) =>
          program.racers[boat].name !== null && program.racers[boat].national_win_rate !== null,
      ),
    ],
    [
      'the preview is missing an exhibition time',
      everyBoat((boat) => preview.racers[boat].exhibition_time !== null),
    ],
    [
      'the result has no wind speed or weather',
      result.wind_speed !== null && result.weather_number !== null,
    ],
    [
      'the result is missing a finishing place',
      everyBoat((boat) => result.racers[boat].place_number !== null),
    ],
    ['the result has no trifecta payout', result.payouts.trifecta.length > 0],
    ['the odds have no win odds for boat 1', odds.win[1] !== null],
    ['the odds have no trifecta odds for 1-2-3', odds.trifecta[1]?.[2]?.[3] != null],
  ];

  return checks.filter(([, isFine]) => !isFine).map(([problem]) => problem);
}
