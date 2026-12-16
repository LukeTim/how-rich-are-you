/**
 * The modified OECD equivalence scale, rescaled so that a couple with no
 * children scores 1 — the convention ONS uses for household income statistics.
 */
export const MODIFIED_OECD_SCALE = Object.freeze({
  firstAdult: 0.67,
  additionalAdult: 0.33,
  child14OrOver: 0.33,
  childUnder14: 0.2,
});

/**
 * @param {{adults: number, childrenUnder14?: number, children14OrOver?: number}} household
 */
export function equivalenceFactor({ adults, childrenUnder14 = 0, children14OrOver = 0 }, scale = MODIFIED_OECD_SCALE) {
  if (!(adults >= 1)) throw new Error('A household needs at least one adult');
  return (
    scale.firstAdult +
    scale.additionalAdult * (adults - 1) +
    scale.child14OrOver * children14OrOver +
    scale.childUnder14 * childrenUnder14
  );
}

const counted = (count, singular, plural) => `${count} ${count === 1 ? singular : plural}`;

/** "2 adults and 2 children under 14", "1 adult, 1 child under 14 and 1 child aged 14 or over". */
export function describeHousehold({ adults, childrenUnder14 = 0, children14OrOver = 0 }) {
  const members = [counted(adults, 'adult', 'adults')];
  if (childrenUnder14) members.push(`${counted(childrenUnder14, 'child', 'children')} under 14`);
  if (children14OrOver) members.push(`${counted(children14OrOver, 'child', 'children')} aged 14 or over`);
  return members.length === 1 ? members[0] : `${members.slice(0, -1).join(', ')} and ${members.at(-1)}`;
}
