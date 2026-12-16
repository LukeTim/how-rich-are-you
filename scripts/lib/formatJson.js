/**
 * JSON for files kept in the repository: indented like JSON.stringify(value, null, 2),
 * but with arrays of plain values (and of pairs such as [percentile, value]) on one
 * line, and short objects of plain values too. A distribution then takes one line
 * rather than forty, which keeps the data files small and their diffs readable.
 */
const SHORT_OBJECT = 100;

const isPlain = (value) => value === null || typeof value !== 'object';
const isFlatArray = (value) => Array.isArray(value) && value.every((item) => isPlain(item) || (Array.isArray(item) && item.every(isPlain)));

function inline(value) {
  if (isPlain(value) || isFlatArray(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return null;
  const entries = Object.entries(value).filter(([, item]) => item !== undefined);
  if (!entries.every(([, item]) => isPlain(item))) return null;
  const text = `{${entries.map(([key, item]) => `${JSON.stringify(key)}: ${JSON.stringify(item)}`).join(', ')}}`;
  return text.length <= SHORT_OBJECT ? text : null;
}

export function formatJson(value, indent = '') {
  const single = inline(value);
  if (single !== null) return single;

  const inner = `${indent}  `;
  const isArray = Array.isArray(value);
  const entries = isArray
    ? value.map((item) => formatJson(item ?? null, inner))
    : Object.entries(value)
        .filter(([, item]) => item !== undefined)
        .map(([key, item]) => `${JSON.stringify(key)}: ${formatJson(item, inner)}`);
  const [open, close] = isArray ? ['[', ']'] : ['{', '}'];
  return entries.length ? `${open}\n${entries.map((entry) => `${inner}${entry}`).join(',\n')}\n${indent}${close}` : `${open}${close}`;
}
