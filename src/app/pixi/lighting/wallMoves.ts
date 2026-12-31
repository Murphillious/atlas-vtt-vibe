import type { Point } from '../../types/visionTypes';
import type { WallSegment } from '../../types/wallTypes';
import { wallList } from '../../vision/wallList';
import { sameJoint, wallEndReach } from './wallEnds';

/** Where a wall's two ends are. */
export interface WallPlace {
  id: string;
  p1: Point;
  p2: Point;
}

/** Pairs of a moved end and an end that stays: above this a move lands where the pointer is, since comparing them all at every step would stall the drag. */
const MAX_SNAP_PAIRS = 500_000;

/** The places of the walls `ids` as they are, those the record does not hold left out. */
export function placesOf(ids: readonly string[], walls: Record<string, WallSegment>): WallPlace[] {
  return ids.flatMap((id) => {
    const wall = walls[id];
    return wall ? [{ id, p1: { ...wall.p1 }, p2: { ...wall.p2 } }] : [];
  });
}

/** `places`, every end moved by `shift`. */
export function shifted(places: readonly WallPlace[], shift: Point): WallPlace[] {
  const move = (point: Point): Point => ({ x: point.x + shift.x, y: point.y + shift.y });
  return places.map(({ id, p1, p2 }) => ({ id, p1: move(p1), p2: move(p2) }));
}

/** The joints of `places`: each place where its walls end, once. */
export function jointsOf(places: readonly WallPlace[]): Point[] {
  const joints: Point[] = [];
  for (const end of places.flatMap(({ p1, p2 }) => [p1, p2])) {
    if (!joints.some((joint) => sameJoint(joint, end))) joints.push(end);
  }
  return joints;
}

/** The ends of the walls that stay while those of `moving` are dragged. */
export function stayingEnds(walls: Record<string, WallSegment>, moving: ReadonlySet<string>): Point[] {
  return wallList(walls).flatMap((wall) => (moving.has(wall.id) ? [] : [wall.p1, wall.p2]));
}

/**
 * `shift`, or the shift nearest to it that lands one of the moved `joints` on one of the `staying` wall ends
 * within reach at viewport `zoom`: walls dragged up to others join them exactly, as a dragged joint does.
 */
export function shiftOntoWallEnd(joints: readonly Point[], staying: readonly Point[], shift: Point, zoom: number): Point {
  if (joints.length * staying.length > MAX_SNAP_PAIRS) return shift;
  let best = wallEndReach(zoom);
  let found = shift;
  for (const joint of joints) {
    const x = joint.x + shift.x;
    const y = joint.y + shift.y;
    for (const end of staying) {
      const distance = Math.hypot(end.x - x, end.y - y);
      if (distance > best) continue;
      best = distance;
      found = { x: end.x - joint.x, y: end.y - joint.y };
    }
  }
  return found;
}
