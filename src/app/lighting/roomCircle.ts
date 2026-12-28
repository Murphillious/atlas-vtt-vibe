import type { Point } from '../types/visionTypes';

/** How far, in map pixels, a side of the outline may lie inside the circle it stands for. */
const CHORD_DEPTH = 1;
/** The fewest sides a circle has, however small: fewer read as a polygon. */
const MIN_SIDES = 16;
/** The most sides a circle has, however large: every side is a wall for sight and light. */
const MAX_SIDES = 96;

/** How many sides the outline of a circle of `radius` map pixels has: as few as keep every side within `CHORD_DEPTH` of the circle. */
export function circleSides(radius: number): number {
  if (!(radius > CHORD_DEPTH)) return MIN_SIDES;
  const sides = Math.ceil(Math.PI / Math.acos(1 - CHORD_DEPTH / radius));
  // A multiple of four, so the outline has a corner straight above, below, left and right of the centre.
  return Math.min(MAX_SIDES, Math.max(MIN_SIDES, Math.ceil(sides / 4) * 4));
}

/**
 * The outline of a circle as the rooms mode carves it (a round tower): a regular polygon with its
 * corners on the circle, the first straight right of the centre. None for a radius that is no
 * positive finite number.
 */
export function circleOutline(centre: Point, radius: number): Point[] {
  if (!Number.isFinite(radius) || radius <= 0 || !Number.isFinite(centre.x) || !Number.isFinite(centre.y)) return [];
  const sides = circleSides(radius);
  const outline: Point[] = [];
  for (let i = 0; i < sides; i++) {
    const angle = (i / sides) * 2 * Math.PI;
    outline.push({ x: centre.x + radius * Math.cos(angle), y: centre.y + radius * Math.sin(angle) });
  }
  return outline;
}
