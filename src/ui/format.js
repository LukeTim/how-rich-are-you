const wholePounds = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });

/** £34,229 — or, with `compact`, £34k / £1.4m. */
export function formatMoney(value, { compact = false } = {}) {
  if (!compact || Math.abs(value) < 10_000) return wholePounds.format(value);
  const [divisor, suffix] = Math.abs(value) >= 1_000_000 ? [1_000_000, 'm'] : [1_000, 'k'];
  const scaled = value / divisor;
  const digits = Math.abs(scaled) < 10 && suffix === 'm' ? 1 : 0;
  return `${value < 0 ? '-' : ''}£${Math.abs(scaled).toFixed(digits).replace(/\.0$/, '')}${suffix}`;
}

/** Rounds a large figure to 3 significant digits for estimates: £191,283 -> £191,000. */
export function formatApproxMoney(value) {
  const magnitude = 10 ** Math.max(0, Math.floor(Math.log10(Math.abs(value))) - 2);
  return wholePounds.format(Math.round(value / magnitude) * magnitude);
}

/**
 * The smallest "top"/"bottom" group you belong to, as people say it:
 * "Top 33%", "Top 0.4%", "Bottom 16%". Rounds outwards, so the claim is always true.
 */
export function formatRank(percentile) {
  const roundUp = (share) => (share < 1 ? Math.max(0.1, Math.ceil(share * 10) / 10).toFixed(1) : Math.ceil(share - 1e-9));
  return percentile >= 50 ? `Top ${roundUp(100 - percentile)}%` : `Bottom ${roundUp(percentile)}%`;
}

/** The share of people below you, as a whole number the sentence can carry: "63%", "less than 1%". */
export function formatShareBelow(percentile) {
  if (percentile < 1) return 'less than 1%';
  if (percentile >= 99) return `${Math.min(99.9, Math.floor(percentile * 10) / 10)}%`;
  return `${Math.floor(percentile)}%`;
}

/** 1st, 2nd, 3rd, 11th, 22nd... */
export function formatOrdinal(n) {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th');
  return `${n}${suffix}`;
}

export function formatPercent(value, digits = 1) {
  return `${value.toFixed(digits).replace(/\.0$/, '')}%`;
}

export function formatDate(isoDate) {
  return new Date(isoDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function capitalise(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
