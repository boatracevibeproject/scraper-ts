/**
 * @throws {RangeError}
 */
export function assertStadiumNumber(stadiumNumber: number): void {
  assertIntegerBetween('stadiumNumber', stadiumNumber, 1, 24);
}

/**
 * @throws {RangeError}
 */
export function assertRaceNumber(raceNumber: number): void {
  assertIntegerBetween('raceNumber', raceNumber, 1, 12);
}

function assertIntegerBetween(name: string, value: number, min: number, max: number): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${name} must be an integer between ${min} and ${max}, ${value} given.`);
  }
}
