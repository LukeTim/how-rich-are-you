/**
 * @typedef {{label: string, minAge: number, maxAge: number|null}} AgeBand
 */

/** @returns {T|null} the band containing `age` */
export function findAgeBand(bands, age) {
  if (age === null || age === undefined) return null;
  return bands.find(({ minAge, maxAge }) => age >= minAge && (maxAge === null || age <= maxAge)) ?? null;
}

/** "aged 30 to 39", "aged 60 and over", "aged under 16". */
export function describeAgeBand({ minAge, maxAge }) {
  if (maxAge === null) return `aged ${minAge} and over`;
  if (minAge === 0) return `aged under ${maxAge + 1}`;
  return `aged ${minAge} to ${maxAge}`;
}
