/**
 * Loads map outlines written by scripts/update-map.js: the UK's regions, or
 * each region's local authorities.
 * @returns {Promise<object>}
 */
export async function loadMapShapes(url, fetchImpl = globalThis.fetch) {
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`Could not load the map (${url}): HTTP ${response.status}`);
  return response.json();
}
