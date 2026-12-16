/**
 * Small planar geometry helpers for turning boundary files into SVG paths.
 * Points are [x, y] pairs; a ring is a closed list of points (first ≠ last).
 */

/** The polygons of a GeoJSON Polygon or MultiPolygon, each a list of rings, without repeated closing points. */
export function polygonsOf({ type, coordinates }) {
  const polygons = type === 'Polygon' ? [coordinates] : type === 'MultiPolygon' ? coordinates : [];
  if (!polygons.length) throw new Error(`Unsupported geometry type: ${type}`);
  return polygons.map((rings) => rings.map((ring) => openRing(ring)));
}

const openRing = (ring) => {
  const [first, last] = [ring[0], ring.at(-1)];
  return first[0] === last[0] && first[1] === last[1] ? ring.slice(0, -1) : ring.slice();
};

/** Unsigned area of a ring (shoelace formula). */
export function ringArea(ring) {
  let twice = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    twice += x1 * y2 - x2 * y1;
  }
  return Math.abs(twice) / 2;
}

export function bounds(points) {
  let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  return { minX, minY, maxX, maxY };
}

function distanceToSegment([px, py], [ax, ay], [bx, by]) {
  const [dx, dy] = [bx - ax, by - ay];
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared)) : 0;
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Douglas–Peucker simplification of an open line, keeping both ends. */
export function simplifyLine(points, tolerance) {
  if (points.length < 3) return points.slice();
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop();
    let [farthest, distance] = [-1, tolerance];
    for (let i = start + 1; i < end; i++) {
      const d = distanceToSegment(points[i], points[start], points[end]);
      if (d > distance) [farthest, distance] = [i, d];
    }
    if (farthest > 0) {
      keep[farthest] = 1;
      stack.push([start, farthest], [farthest, end]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Simplifies a ring by splitting it at the point farthest from its start. */
export function simplifyRing(ring, tolerance) {
  if (ring.length <= 4) return ring.slice();
  let [split, farthest] = [0, -1];
  ring.forEach(([x, y], i) => {
    const d = Math.hypot(x - ring[0][0], y - ring[0][1]);
    if (d > farthest) [split, farthest] = [i, d];
  });
  const first = simplifyLine(ring.slice(0, split + 1), tolerance);
  const second = simplifyLine([...ring.slice(split), ring[0]], tolerance);
  return [...first, ...second.slice(1, -1)];
}

/**
 * An SVG path for rings of points, rounded to `digits` decimal places. Each ring
 * starts with an absolute move and continues with relative lines, which keeps
 * the numbers short. Points that round together merge.
 */
export function svgPath(rings, digits = 0) {
  const factor = 10 ** digits;
  const numbers = (values) => values.reduce((text, value, i) => `${text}${i && value >= 0 ? ' ' : ''}${value / factor}`, '');
  return rings
    .map((ring) => ring.map(([x, y]) => [Math.round(x * factor), Math.round(y * factor)]))
    .map((ring) => ring.filter(([x, y], i, all) => {
      const [px, py] = all[(i || all.length) - 1];
      return x !== px || y !== py;
    }))
    .filter((ring) => ring.length >= 3)
    .map(([first, ...rest]) => {
      const steps = rest.flatMap(([x, y], i) => {
        const [px, py] = i ? rest[i - 1] : first;
        return [x - px, y - py];
      });
      return `M${numbers(first)}l${numbers(steps)}z`;
    })
    .join('');
}

/**
 * Fits `box` (in metres, y pointing north) into a frame `width` across and at most
 * `maxHeight` tall, less a margin, centred across. Returns the frame's size and the
 * projection into it (y pointing down, as on screen).
 * @returns {{scale: number, width: number, height: number, project: ([x, y]: number[]) => number[]}}
 */
export function fitFrame(box, { width, maxHeight, margin }) {
  const [boxWidth, boxHeight] = [box.maxX - box.minX, box.maxY - box.minY];
  const scale = Math.min((width - 2 * margin) / boxWidth, (maxHeight - 2 * margin) / boxHeight);
  const left = (width - boxWidth * scale) / 2;
  return {
    scale,
    width,
    height: Math.ceil(boxHeight * scale + 2 * margin),
    project: ([x, y]) => [left + (x - box.minX) * scale, margin + (box.maxY - y) * scale],
  };
}
