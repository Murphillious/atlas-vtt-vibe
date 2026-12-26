import type { SheetPoint, SketchStroke } from './sketchInks';

/**
 * What a sketch's wall and rock lines enclose, snapped to the sheet's squares. Wall lines are
 * drawn on a grid four times as fine as the squares and widened a little, so a loop that does not
 * quite close still holds; what cannot be reached from the sheet's edge is inside, and a square is
 * floor where at least half of it is. A wall line inside the floor makes the squares it crosses
 * rock; a rock line makes rock of the squares it covers, or a boulder where it covers none.
 */

/** Fine cells a side of a square. */
const FINE = 4;
/** A square is floor (or rock, under a rock line) from this share of it. */
const HALF = (FINE * FINE) / 2;
/** How far from the outside, in fine cells, a wall line still is the outline and not a wall inside the floor. */
const OUTLINE_REACH = 3;
/** A wall inside the floor makes rock of a square it crosses for at least this length, in squares. */
const CROSSED = 0.3;
/** The least and most a boulder is scaled. */
const BOULDER_SCALE = { min: 0.6, max: 2 } as const;

export interface SheetSize {
  columns: number;
  rows: number;
}

/** A boulder: its middle in squares, and its scale (1 is about a square). */
export interface SketchBoulder {
  x: number;
  y: number;
  scale: number;
}

/** A sketch's floor as squares of the sheet. */
export interface SketchFloor {
  size: SheetSize;
  /** Whether square (x, y) is floor. */
  isFloor(x: number, y: number): boolean;
  /** Every floor square, row by row. */
  cells: SheetPoint[];
  boulders: SketchBoulder[];
}

/** A grid of flags, one per fine cell or per square. */
class Flags {
  readonly data: Uint8Array;

  constructor(readonly width: number, readonly height: number) {
    this.data = new Uint8Array(width * height);
  }

  has(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height && this.data[y * this.width + x] === 1;
  }

  set(x: number, y: number): void {
    if (x >= 0 && y >= 0 && x < this.width && y < this.height) this.data[y * this.width + x] = 1;
  }

  /** These flags and every cell beside one (corners too), `rounds` times; only into cells `into` has, where given. */
  grown(rounds: number, into?: Flags): Flags {
    if (rounds <= 0) return this;
    const next = new Flags(this.width, this.height);
    next.data.set(this.data);
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (!this.has(x, y)) continue;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!into || into.has(x + dx, y + dy)) next.set(x + dx, y + dy);
      }
    }
    return next.grown(rounds - 1, into);
  }
}

/** The points of a line a tenth of a fine cell apart at most, each with the length it stands for, in squares. */
function samples(points: readonly SheetPoint[]): { at: SheetPoint; length: number }[] {
  const first = points[0];
  if (!first) return [];
  if (points.length === 1) return [{ at: first, length: 0 }];
  const out: { at: SheetPoint; length: number }[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(length * FINE * 4));
    for (let step = 0; step < steps; step++) {
      const t = (step + 0.5) / steps;
      out.push({ at: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, length: length / steps });
    }
  }
  return out;
}

/** The fine cells no way leads to from the sheet's edge past `closed`, stepping side to side. */
function outsideOf(closed: Flags): Flags {
  const outside = new Flags(closed.width, closed.height);
  const stack: number[] = [];
  const visit = (x: number, y: number): void => {
    if (x < 0 || y < 0 || x >= closed.width || y >= closed.height || closed.has(x, y) || outside.has(x, y)) return;
    outside.set(x, y);
    stack.push(x, y);
  };
  for (let x = 0; x < closed.width; x++) {
    visit(x, 0);
    visit(x, closed.height - 1);
  }
  for (let y = 0; y < closed.height; y++) {
    visit(0, y);
    visit(closed.width - 1, y);
  }
  while (stack.length > 0) {
    const y = stack.pop()!;
    const x = stack.pop()!;
    visit(x + 1, y);
    visit(x - 1, y);
    visit(x, y + 1);
    visit(x, y - 1);
  }
  return outside;
}

/** Whether `p` lies inside the closed outline `ring` (even-odd). */
function inRing(ring: readonly SheetPoint[], p: SheetPoint): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i]!;
    const b = ring[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function boxOf(points: readonly SheetPoint[]): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY };
}

/** The squares a rock line covers at least half of. */
function coveredSquares(ring: readonly SheetPoint[], size: SheetSize): SheetPoint[] {
  const box = boxOf(ring);
  const covered: SheetPoint[] = [];
  for (let y = Math.max(0, Math.floor(box.minY)); y <= Math.min(size.rows - 1, Math.floor(box.maxY)); y++) {
    for (let x = Math.max(0, Math.floor(box.minX)); x <= Math.min(size.columns - 1, Math.floor(box.maxX)); x++) {
      let count = 0;
      for (let fy = 0; fy < FINE; fy++) for (let fx = 0; fx < FINE; fx++) if (inRing(ring, { x: x + (fx + 0.5) / FINE, y: y + (fy + 0.5) / FINE })) count += 1;
      if (count >= HALF) covered.push({ x, y });
    }
  }
  return covered;
}

/** The floor the sketch's wall and rock lines leave on a sheet of `size` squares. */
export function sketchFloor(strokes: readonly SketchStroke[], size: SheetSize): SketchFloor {
  const walls = strokes.filter((stroke) => stroke.pen === 'wall').map((stroke) => samples(stroke.points));
  const lines = new Flags(size.columns * FINE, size.rows * FINE);
  for (const line of walls) for (const { at } of line) lines.set(Math.floor(at.x * FINE), Math.floor(at.y * FINE));
  const closed = lines.grown(1);
  const outside = outsideOf(closed);

  // What the lines enclose, with the lines themselves: the floor reaches the middle of its outline
  const enclosed = new Flags(lines.width, lines.height);
  for (let i = 0; i < enclosed.data.length; i++) enclosed.data[i] = outside.data[i] === 0 && closed.data[i] === 0 ? 1 : 0;
  const inside = enclosed.grown(2, closed);

  const floor = new Flags(size.columns, size.rows);
  // The sheet's outermost squares stay rock: room for the wall's ink and its hatching
  for (let y = 1; y < size.rows - 1; y++) {
    for (let x = 1; x < size.columns - 1; x++) {
      let count = 0;
      for (let fy = 0; fy < FINE; fy++) for (let fx = 0; fx < FINE; fx++) if (inside.has(x * FINE + fx, y * FINE + fy)) count += 1;
      if (count >= HALF) floor.set(x, y);
    }
  }

  // Walls inside the floor: lines farther from the outside than the outline is
  const nearOutside = outside.grown(OUTLINE_REACH);
  const crossed = new Map<number, { inner: number; all: number }>();
  for (const line of walls) {
    for (const { at, length } of line) {
      const x = Math.floor(at.x);
      const y = Math.floor(at.y);
      if (!floor.has(x, y)) continue;
      const key = y * size.columns + x;
      const sums = crossed.get(key) ?? { inner: 0, all: 0 };
      sums.all += length;
      if (!nearOutside.has(Math.floor(at.x * FINE), Math.floor(at.y * FINE))) sums.inner += length;
      crossed.set(key, sums);
    }
  }
  const rock = new Flags(size.columns, size.rows);
  for (const [key, sums] of crossed) if (sums.inner >= CROSSED) rock.set(key % size.columns, Math.floor(key / size.columns));
  // Where such a wall meets the outline its last square is near the outside: it closes the gap all the same
  const sealed: SheetPoint[] = [];
  for (const [key, sums] of crossed) {
    const x = key % size.columns;
    const y = Math.floor(key / size.columns);
    if (rock.has(x, y) || sums.all < CROSSED) continue;
    const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
    if (beside.some(([dx, dy]) => rock.has(x + dx, y + dy)) && beside.some(([dx, dy]) => !floor.has(x + dx, y + dy))) sealed.push({ x, y });
  }
  for (const c of sealed) rock.set(c.x, c.y);

  const boulders: SketchBoulder[] = [];
  for (const stroke of strokes) {
    if (stroke.pen !== 'rock' || stroke.points.length === 0) continue;
    const covered = stroke.points.length >= 3 ? coveredSquares(stroke.points, size).filter((c) => floor.has(c.x, c.y)) : [];
    if (covered.length > 0) {
      for (const c of covered) rock.set(c.x, c.y);
      continue;
    }
    const box = boxOf(stroke.points);
    const scale = Math.min(BOULDER_SCALE.max, Math.max(BOULDER_SCALE.min, Math.max(box.maxX - box.minX, box.maxY - box.minY)));
    boulders.push({ x: (box.minX + box.maxX) / 2, y: (box.minY + box.maxY) / 2, scale });
  }

  const isFloor = (x: number, y: number): boolean => floor.has(x, y) && !rock.has(x, y);
  const cells: SheetPoint[] = [];
  for (let y = 0; y < size.rows; y++) for (let x = 0; x < size.columns; x++) if (isFloor(x, y)) cells.push({ x, y });
  return { size, isFloor, cells, boulders: boulders.filter((boulder) => isFloor(Math.floor(boulder.x), Math.floor(boulder.y))) };
}
