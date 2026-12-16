const MULTIPLIERS = { k: 1_000, m: 1_000_000, bn: 1_000_000_000 };

/**
 * Reads an amount the way people type it: "45000", "£45,000", "45k", "1.2m", "-3,000".
 * @returns {number|null} null when blank or unreadable
 */
export function parseMoney(text) {
  const cleaned = String(text ?? '').trim().toLowerCase().replace(/[£,\s]/g, '');
  if (!cleaned) return null;
  const match = cleaned.match(/^(-?\d*\.?\d+)(k|m|bn)?$/);
  if (!match) return null;
  return Number(match[1]) * (MULTIPLIERS[match[2]] ?? 1);
}
