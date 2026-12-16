/** Parsers for the category labels used in ONS tables. */

/**
 * "16-17", "25 to 34", "60+", "Under 16", "    18-21b" (footnote suffix) -> { label, minAge, maxAge }.
 * @returns {{label: string, minAge: number, maxAge: number|null} | null}
 */
export function parseAgeBand(rawLabel) {
  const text = String(rawLabel).trim();
  let match = text.match(/^(\d+)\s*(?:-|to)\s*(\d+)[a-z]?$/i);
  if (match) return { label: `${match[1]}-${match[2]}`, minAge: Number(match[1]), maxAge: Number(match[2]) };

  match = text.match(/^(\d+)\s*\+[a-z]?$/i);
  if (match) return { label: `${match[1]}+`, minAge: Number(match[1]), maxAge: null };

  match = text.match(/^under\s+(\d+)$/i);
  if (match) return { label: `Under ${match[1]}`, minAge: 0, maxAge: Number(match[1]) - 1 };

  return null;
}

/** "£20,000" -> 20000, "£1 million" -> 1000000. */
export function parseMoneyAmount(text) {
  const match = String(text).match(/£\s*([\d,.]+)\s*(million|m\b)?/i);
  if (!match) return null;
  const amount = Number(match[1].replace(/,/g, ''));
  return match[2] ? amount * 1_000_000 : amount;
}

/**
 * Wealth band labels: "Less than £20,000", "£20,000 but < £85,000", "£1 million or more".
 * @returns {{lower: number|null, upper: number|null} | null}
 */
export function parseMoneyBand(rawLabel) {
  const text = String(rawLabel).replace(/\s+/g, ' ').trim();
  let match = text.match(/^less than (£.+)$/i);
  if (match) return { lower: null, upper: parseMoneyAmount(match[1]) };

  match = text.match(/^(£.+?) but < (£.+)$/i);
  if (match) return { lower: parseMoneyAmount(match[1]), upper: parseMoneyAmount(match[2]) };

  match = text.match(/^(£.+?) or more$/i);
  if (match) return { lower: parseMoneyAmount(match[1]), upper: null };

  return null;
}
