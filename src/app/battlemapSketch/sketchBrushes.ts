import type { CellPoint, DungeonColumn, DungeonProp, DungeonTree, DungeonWater, PropKind } from '../dungeons/model';
import { hash2 } from '../dungeons/render/art/noise';
import { subtractRings, unionRings } from '../dungeons/render/clipShapes';
import { signedArea2 } from '../dungeons/render/geometry';
import { clamp } from '../utils/math';
import type { SheetPoint, SketchBrush, SketchStroke } from './sketchInks';
import { crossedSquares, type SheetSize } from './sketchRaster';
import { squareRing } from './sketchSquares';
import { flowWater, isFlowBrush } from './sketchWays';

/** A bush's crown, and the widest a tree's may be, in squares. */
const BUSH_RADIUS = 0.5;
const MAX_RADIUS = 3.5;
/** A mark this much longer than it is wide is a row of pieces along it, not one piece. */
const ROW_RATIO = 2.5;
/** How far apart the pieces of a row stand, in squares: bushes close, what is a square wide with room between. */
const BUSH_STEP = 0.9;
const PIECE_STEP = 1.5;
/** The pool a dot of water is, and the points its round outline has. */
const POOL_RADIUS = 0.75;
const POOL_POINTS = 20;
/** The dry land a dot of island is. */
const ISLAND_RADIUS = 0.6;

/** The generator's piece each brush sets down; the others are drawn otherwise (trees, pillars, water). */
const PROP_OF: Partial<Record<SketchBrush, PropKind>> = {
  statue: 'statue',
  fountain: 'fountain',
  well: 'well',
  campfire: 'campfire',
  stalagmites: 'stalagmites',
  crystals: 'crystals',
  mushrooms: 'mushrooms',
};

/** What the brushes of a sketch set down, in squares. A prop has no room yet: the floor under it says which. */
export interface SketchScenery {
  trees: DungeonTree[];
  props: Omit<DungeonProp, 'room'>[];
  columns: DungeonColumn[];
  water: DungeonWater[];
  /** Dry land drawn in the water, each an outline: the water is already cut round them. */
  islands: CellPoint[][];
}

/** A number from 0 to 1 that a place always gets, so the same sketch gives the same map. */
const chance = (x: number, y: number, salt: number): number => hash2(Math.round(x * 100), Math.round(y * 100), salt);

/** The points of a line `step` apart along it, from its start. */
function along(points: readonly SheetPoint[], step: number): SheetPoint[] {
  const first = points[0];
  if (!first) return [];
  const placed = [first];
  let owed = step;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1]!;
    const b = points[index]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    let at = owed;
    for (; at <= length; at += step) placed.push({ x: a.x + ((b.x - a.x) * at) / length, y: a.y + ((b.y - a.y) * at) / length });
    owed = at - length;
  }
  return placed;
}

/** A mark as a brush reads it: a row along a long, thin one, else one place at its middle; `reach` is half its mean breadth. */
export interface MarkShape {
  row: boolean;
  at: SheetPoint[];
  reach: number;
}

function placesOf(points: readonly SheetPoint[], step: number): MarkShape {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [long, short] = [Math.max(maxX - minX, maxY - minY), Math.min(maxX - minX, maxY - minY)];
  const row = long > 1 && long > short * ROW_RATIO;
  return { row, at: row ? along(points, step) : [{ x: (minX + maxX) / 2, y: (minY + maxY) / 2 }], reach: (maxX - minX + maxY - minY) / 4 };
}

/** How near its start a mark must end, in squares, to be an outline and no line. */
const CLOSING_GAP = 0.75;

/** Whether a mark is an outline come back to its start round some ground: a long rectangle is a shape, where a line as long is a trench. */
export function closes(points: readonly SheetPoint[]): boolean {
  const [first, last] = [points[0], points[points.length - 1]];
  return points.length >= 4 && first !== undefined && last !== undefined && Math.hypot(last.x - first.x, last.y - first.y) < CLOSING_GAP && Math.abs(signedArea2(points)) / 2 > CLOSING_GAP;
}

const round = (c: SheetPoint, radius: number): CellPoint[] => Array.from({ length: POOL_POINTS }, (_, k) => ({ x: c.x + Math.cos((k / POOL_POINTS) * Math.PI * 2) * radius, y: c.y + Math.sin((k / POOL_POINTS) * Math.PI * 2) * radius }));

/**
 * What a sketch's brush marks set down. A dot or a small scribble is one piece (a bush, a pool, a
 * pillar, a statue); a larger mark about as wide as tall is one as large as it (a tree whose crown
 * fills it, a pool with the outline drawn); a long thin mark is a row along it. What would stand
 * off the sheet is left out.
 */
export function sketchScenery(strokes: readonly SketchStroke[], size: SheetSize): SketchScenery {
  const scenery: SketchScenery = { trees: [], props: [], columns: [], water: [], islands: [] };
  const onSheet = (p: SheetPoint): boolean => p.x >= 0 && p.y >= 0 && p.x <= size.columns && p.y <= size.rows;
  strokes.forEach((stroke, index) => {
    const brush = stroke.pen === 'brush' ? stroke.brush : undefined;
    if (!brush || stroke.points.length === 0) return;
    const prop = PROP_OF[brush];
    if (stroke.cells && (brush === 'water' || brush === 'island')) {
      // Painted by squares: the squares themselves, as one shape
      const rings = unionRings(crossedSquares(stroke.points, size).map(squareRing));
      if (brush === 'water') scenery.water.push(...rings.map((outline) => ({ outline })));
      else scenery.islands.push(...rings);
      return;
    }
    if (isFlowBrush(brush)) {
      scenery.water.push(...flowWater(stroke.points, brush).map((outline) => ({ outline })));
      return;
    }
    const spots = stroke.cells ? { row: true, at: crossedSquares(stroke.points, size).map((c) => ({ x: c.x + 0.5, y: c.y + 0.5 })), reach: 0.5 } : null;
    const { row, at, reach } = spots ?? placesOf(stroke.points, brush === 'foliage' ? BUSH_STEP : brush === 'water' ? POOL_RADIUS : brush === 'island' ? ISLAND_RADIUS * 2 : PIECE_STEP);
    const places = at.filter(onSheet);
    if (brush === 'foliage') {
      for (const p of places) scenery.trees.push({ ...p, radius: row ? BUSH_RADIUS * (0.8 + 0.5 * chance(p.x, p.y, 1)) : clamp(reach, BUSH_RADIUS, MAX_RADIUS) });
    } else if (brush === 'water') {
      if ((!row || closes(stroke.points)) && reach > POOL_RADIUS) scenery.water.push({ outline: stroke.points.map((p) => ({ x: p.x, y: p.y })) });
      else for (const p of places) scenery.water.push({ outline: round(p, POOL_RADIUS) });
    } else if (brush === 'island') {
      if ((!row || closes(stroke.points)) && reach > ISLAND_RADIUS) scenery.islands.push(stroke.points.map((p) => ({ x: p.x, y: p.y })));
      else for (const p of places) scenery.islands.push(round(p, ISLAND_RADIUS));
    } else if (brush === 'pillar') {
      for (const p of places) scenery.columns.push({ ...p, radius: row ? 0.35 : clamp(reach, 0.35, 1), square: false, shattered: false });
    } else if (prop) {
      for (const p of places) scenery.props.push({ kind: prop, ...p, rotation: chance(p.x, p.y, index) * Math.PI * 2, scale: row ? 1 : clamp(reach * 2, 1, 2.5) });
    }
  });
  // Water less its islands, as clipping gives it back: an island wholly in a pool is a ring wound the other way, which the renderer's fill leaves dry.
  // Waters that meet are one water: a river through a pool, two streams that join
  if (scenery.water.length > 1) scenery.water = unionRings(scenery.water.map((pool) => pool.outline)).map((outline) => ({ outline }));
  if (scenery.islands.length > 0 && scenery.water.length > 0) scenery.water = subtractRings(scenery.water.map((pool) => pool.outline), scenery.islands).map((outline) => ({ outline }));
  return scenery;
}

/** What kind of shape a mark is: a long thin line, a drawn shape or a dot. */
export const markShape = (points: readonly SheetPoint[]): MarkShape => placesOf(points, PIECE_STEP);

/** Whether `p` lies inside the closed outline `ring`. */
export function insideOutline(p: SheetPoint, ring: readonly SheetPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = [ring[i]!, ring[j]!];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
