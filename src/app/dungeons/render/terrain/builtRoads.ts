import { normalAt } from '../../forest/riverShape';
import type { DungeonRoad } from '../../model';
import type { Hand } from '../art/hand';
import { polysPath } from '../art/paths';
import { onCaveFloor } from '../cave/caveArt';
import { grownRings, intersectRings, unionRings } from '../clipShapes';
import { roadBand, rutRings } from '../forest/roads';
import { pointInPolygon, pointsBounds, type Vec } from '../geometry';
import { resampled } from '../vertical/runs';
import { cellRings } from './cellRings';
import { brokenLedges } from './drops';

/**
 * Roads on a floor that is no forest's, whose woods draw their own: in a built place a way of
 * dressed flags laid across it, in a cave the floor worn darker between broken edges, with a cart
 * road's ruts. They lie on the floor only, however far their line runs.
 */

/** How far apart a paved road's flags are jointed along it, in cells. */
const FLAG = 0.5;
/** How far a road keeps from the floor's edge, in cells. */
const WALL_GAP = 0.06;
/** How much darker worn ground is than the floor round it. */
const WORN = 0.14;

const within = (rings: readonly Vec[][], p: Vec): boolean => rings.some((ring) => pointInPolygon(ring, p.x, p.y));

/**
 * The joints of a paved road: lines across it, each kept where its middle lies on the road as
 * drawn (`on`) and on no other road's flags (`others`), so where two roads meet one is laid through.
 */
function joints(road: DungeonRoad, on: readonly Vec[][], others: readonly Vec[][]): Vec[][] {
  const line = resampled(road.points, FLAG);
  return line.flatMap((p, i) => {
    if (!within(on, p) || within(others, p)) return [];
    const n = normalAt(line, i);
    const half = road.width / 2;
    return [[{ x: p.x - n.x * half, y: p.y - n.y * half }, { x: p.x + n.x * half, y: p.y + n.y * half }]];
  });
}

export function drawBuiltRoads(hand: Hand): void {
  const { env } = hand.scene;
  const { floor, model } = env.dungeon;
  const roads = floor.roads ?? [];
  if (roads.length === 0 || model.theme === 'forest') return;
  // A little within the floor, so no road lies over the line of a wall
  const ground = grownRings(cellRings(floor.rooms.flatMap((room) => room.cells ?? [])), -WALL_GAP, 'miter');
  const worn = intersectRings(unionRings(roads.flatMap((road) => roadBand(road, road.width / 2))), ground);
  if (worn.length === 0) return;
  if (!onCaveFloor(env)) {
    hand.surface(polysPath(worn), 'dressed');
    // The broader road is laid through a meeting, and of two as broad the one drawn first
    const through = (road: DungeonRoad, at: number): Vec[][] => roads.flatMap((other, index) => (other.width > road.width || (other.width === road.width && index < at) ? roadBand(other, other.width / 2) : []));
    hand.line(roads.flatMap((road, at) => joints(road, worn, through(road, at))), 'fine');
    for (const ring of worn) hand.edges(ring, false);
    return;
  }
  hand.tone(() => WORN, pointsBounds(worn.flat()), polysPath(worn), 'shade');
  hand.line(brokenLedges(worn, [0.02], 2.4, 0.6), 'fine');
  const ruts = intersectRings(rutRings(roads), ground);
  if (ruts.length > 0) hand.line(brokenLedges(ruts, [0.01], 2.4, 0.66), 'fine');
}
