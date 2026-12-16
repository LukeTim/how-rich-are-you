/**
 * Says what changed between two versions of the data files, for the monthly
 * update's pull request. The update scripts stamp `generatedAt` on every run,
 * so that alone never counts as a change.
 */

const withoutTimestamp = (data) => {
  const { generatedAt, ...rest } = data ?? {};
  return rest;
};

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const formatDay = (isoDate) =>
  new Date(isoDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' });

const release = ({ edition, releaseDate }) =>
  [edition, releaseDate && `released ${formatDay(releaseDate)}`].filter(Boolean).join(', ');

/**
 * The releases that are new in `after`, matched by title.
 * @param {Array<{title: string, edition?: string, releaseDate?: string}>} before
 * @param {Array<{title: string, edition?: string, releaseDate?: string}>} after
 * @returns {string[]}
 */
export function newReleases(before = [], after = []) {
  return after.flatMap((source) => {
    const old = before.find(({ title }) => title === source.title);
    if (!old) return [`${source.title}: ${release(source)} (new source)`];
    if (old.edition === source.edition && old.releaseDate === source.releaseDate) return [];
    return [`${source.title}: ${release(source)}, replacing ${release(old)}`];
  });
}

/** What changed in a boundary file, from its `source` record. */
function describeBoundaries(before, after) {
  const was = before.source?.services ?? [];
  const now = after.source?.services ?? [];
  return same(was, now) ? 'the boundaries changed' : `boundaries now from ${now.join(', ')} (was ${was.join(', ') || 'nothing'})`;
}

/**
 * @param {Array<{file: string, before: object|null, after: object}>} files each data file as committed and as just written
 * @returns {string[]} one line per change, empty when only the timestamps differ
 */
export function describeDataChanges(files) {
  return files.flatMap(({ file, before, after }) => {
    const old = withoutTimestamp(before);
    const current = withoutTimestamp(after);
    if (same(old, current)) return [];

    // The ONS snapshot has one section per dataset, each listing its sources.
    const sections = Object.keys(current).filter((key) => Array.isArray(current[key]?.sources));
    if (!sections.length) return [`${file}: ${describeBoundaries(old, current)}`];

    return sections
      .filter((key) => !same(old[key], current[key]))
      .flatMap((key) => {
        const releases = newReleases(old[key]?.sources, current[key].sources);
        return releases.length
          ? releases.map((line) => `${file} (${key}): ${line}`)
          : [`${file} (${key}): the figures changed without a new release, so ONS may have revised a table in place`];
      });
  });
}
