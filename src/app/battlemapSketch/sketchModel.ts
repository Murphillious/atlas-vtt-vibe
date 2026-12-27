import { cellsBox, unit } from '../dungeons/geometry';
import { DUNGEON_GENERATOR_VERSION, type CellDir, type CellPoint, type DoorKind, type DungeonDoor, type DungeonFloor, type DungeonModel, type DungeonProp, type DungeonRoom } from '../dungeons/model';
import { fnv1a32 } from '../utils/hashing';
import type { SheetPoint, SketchKind, SketchStroke } from './sketchInks';
import { insideOutline, sketchScenery } from './sketchBrushes';
import { sketchBridges } from './sketchBridges';
import { forestRivers, isFlowBrush, sketchRoads } from './sketchWays';
import { floorWater } from '../dungeons/forest/riverShape';
import { sketchFloor, type SheetSize, type SketchFloor } from './sketchRaster';
import { sketchTerrain } from './sketchTerrain';

/**
 * A sketch as a dungeon of one floor, which the dungeon generator's renderer and scene writer take
 * as they take a generated one: a room per piece of floor, a door square per opening mark, a
 * boulder per small rock. The map's image is the whole sheet (`DungeonModel.frame`), so what was
 * drawn lies where it was drawn.
 */

const SIDES: readonly CellDir[] = [{ x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }];

const keyOf = (x: number, y: number): string => `${x},${y}`;

/** The point half way along a line. */
function middleOf(points: readonly SheetPoint[]): SheetPoint | null {
  const first = points[0];
  if (!first) return null;
  let total = 0;
  for (let i = 1; i < points.length; i++) total += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
  let left = total / 2;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length >= left && length > 0) return { x: a.x + ((b.x - a.x) * left) / length, y: a.y + ((b.y - a.y) * left) / length };
    left -= length;
  }
  return first;
}

/** A door square: where it is, which way it leads, and whether it was floor (a hallway closed off). */
interface DoorSquare {
  x: number;
  y: number;
  dir: CellDir;
  kind: DoorKind;
  /** Floor on both sides; false leads out of the map. */
  between: boolean;
}

/** The door a mark on rock square (x, y) makes: between the floor on two opposite sides, else out of the floor on one. */
function doorInRock(x: number, y: number, kind: DoorKind, isFloor: (x: number, y: number) => boolean): DoorSquare | null {
  if (isFloor(x - 1, y) && isFloor(x + 1, y)) return { x, y, dir: { x: 1, y: 0 }, kind, between: true };
  if (isFloor(x, y - 1) && isFloor(x, y + 1)) return { x, y, dir: { x: 0, y: 1 }, kind, between: true };
  const side = SIDES.find((s) => isFloor(x + s.x, y + s.y));
  return side ? { x, y, dir: side, kind, between: false } : null;
}

/**
 * The door a mark at `at` makes. On rock: a door or an opening in that square. On the floor of a
 * hallway one square wide: a door that closes it off (an open passage changes nothing there). On
 * floor beside a wall: the wall's square, as if the mark had been made on it.
 */
function doorAt(at: SheetPoint, kind: DoorKind, isFloor: (x: number, y: number) => boolean): (DoorSquare & { closes: boolean }) | null {
  const x = Math.floor(at.x);
  const y = Math.floor(at.y);
  if (!isFloor(x, y)) {
    const door = doorInRock(x, y, kind, isFloor);
    return door && { ...door, closes: false };
  }
  const across = isFloor(x - 1, y) && isFloor(x + 1, y);
  const along = isFloor(x, y - 1) && isFloor(x, y + 1);
  const walledAcross = !isFloor(x, y - 1) && !isFloor(x, y + 1);
  const walledAlong = !isFloor(x - 1, y) && !isFloor(x + 1, y);
  if (across && walledAcross) return kind === 'door' ? { x, y, dir: { x: 1, y: 0 }, kind, between: true, closes: true } : null;
  if (along && walledAlong) return kind === 'door' ? { x, y, dir: { x: 0, y: 1 }, kind, between: true, closes: true } : null;
  // The nearest wall square beside it
  const walls = SIDES.filter((s) => !isFloor(x + s.x, y + s.y)).map((s) => ({ x: x + s.x, y: y + s.y }));
  walls.sort((a, b) => Math.hypot(a.x + 0.5 - at.x, a.y + 0.5 - at.y) - Math.hypot(b.x + 0.5 - at.x, b.y + 0.5 - at.y));
  for (const wall of walls) {
    const door = doorInRock(wall.x, wall.y, kind, isFloor);
    if (door) return { ...door, closes: false };
  }
  return null;
}

/** The pieces of floor, each the squares one can walk between side to side. */
function pieces(cells: readonly CellPoint[]): CellPoint[][] {
  const left = new Map(cells.map((c) => [keyOf(c.x, c.y), c] as const));
  const out: CellPoint[][] = [];
  for (const start of cells) {
    if (!left.delete(keyOf(start.x, start.y))) continue;
    const piece = [start];
    for (let i = 0; i < piece.length; i++) {
      const c = piece[i]!;
      for (const s of SIDES) {
        const next = left.get(keyOf(c.x + s.x, c.y + s.y));
        if (next && left.delete(keyOf(next.x, next.y))) piece.push(next);
      }
    }
    out.push(piece);
  }
  return out;
}

function roomOf(id: number, cells: CellPoint[]): DungeonRoom {
  return { id, ...cellsBox(cells), cells, kind: 'room', rotunda: false, wing: 'regular', group: id, parent: null, axis: { x: 0, y: 1 }, colonnade: false, boss: false };
}

/** The floor's doors, and the floor without the squares its doors took. */
function doorsOf(strokes: readonly SketchStroke[], floor: SketchFloor): { doors: DoorSquare[]; cells: CellPoint[] } {
  const taken = new Set<string>();
  const doors: DoorSquare[] = [];
  const isFloor = (x: number, y: number): boolean => floor.isFloor(x, y) && !taken.has(keyOf(x, y));
  for (const stroke of strokes) {
    if (stroke.pen !== 'opening' && stroke.pen !== 'door') continue;
    const at = middleOf(stroke.points);
    const door = at && doorAt(at, stroke.pen === 'door' ? 'door' : 'opening', isFloor);
    if (!door || doors.some((other) => other.x === door.x && other.y === door.y)) continue;
    // A door square is no room's floor: the renderer draws it as the way through
    taken.add(keyOf(door.x, door.y));
    doors.push(door);
  }
  return { doors, cells: floor.cells.filter((c) => !taken.has(keyOf(c.x, c.y))) };
}

/** A number that names a sketch: the same lines give the same map, wobbles included. */
function seedOf(strokes: readonly SketchStroke[]): number {
  return fnv1a32(strokes.map((stroke) => `${stroke.pen}${stroke.brush ?? ''}${stroke.cells ? '#' : ''}:${stroke.points.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')}`).join('|'));
}

/**
 * The dungeon a sketch draws on a sheet of `size` squares, or null where its walls enclose no
 * floor. A cavern and a forest get the generator's organic outline; a fortress's walls are whole
 * squares on the grid lines, a mansion's stand on the squares' edges.
 */
export function sketchModel(strokes: readonly SketchStroke[], kind: SketchKind, size: SheetSize): DungeonModel | null {
  // A sheet whose last row is half a square is read with that row whole: no floor lies in a sheet's outermost squares
  const floor = sketchFloor(strokes, { columns: size.columns, rows: Math.ceil(size.rows) });
  const marked = doorsOf(strokes, floor);
  // A forest has no doors: a way marked through the trees is a gap in them, floor like the glades it joins
  const squares = kind === 'forest' ? [] : marked.doors;
  const cells = kind === 'forest' ? [...marked.cells, ...marked.doors.map((door) => ({ x: door.x, y: door.y }))] : marked.cells;
  if (cells.length === 0) return null;
  const floors = pieces(cells);
  const pieceAt = new Map(floors.flatMap((piece, id) => piece.map((c) => [keyOf(c.x, c.y), id] as const)));
  const piece = (x: number, y: number): number | null => pieceAt.get(keyOf(x, y)) ?? null;
  const house = kind === 'mansion';
  const doors: DungeonDoor[] = squares.flatMap((door): DungeonDoor[] => {
    const to = piece(door.x + door.dir.x, door.y + door.dir.y);
    const from = door.between ? piece(door.x - door.dir.x, door.y - door.dir.y) : null;
    if (to === null || (door.between && from === null)) return [];
    const dir = { x: unit(door.dir.x), y: unit(door.dir.y) };
    if (!house) return [{ x: door.x, y: door.y, dir, kind: door.kind, from, to }];
    // A house's door stands on an edge, not in a square: its square is floor of the room it leads into, the door on that square's near edge
    floors[to]!.push({ x: door.x, y: door.y });
    return [{ x: door.x - dir.x, y: door.y - dir.y, dir, kind: door.kind, from, to, edge: true }];
  });
  const rooms = floors.map((each, id) => roomOf(id, each));
  const roomAt = new Map(rooms.flatMap((each) => (each.cells ?? []).map((c) => [keyOf(c.x, c.y), each.id] as const)));
  const room = (x: number, y: number): number | null => roomAt.get(keyOf(x, y)) ?? null;
  const props: DungeonProp[] = floor.boulders.flatMap((boulder, index): DungeonProp[] => {
    const home = room(Math.floor(boulder.x), Math.floor(boulder.y));
    return home === null ? [] : [{ kind: 'boulder', x: boulder.x, y: boulder.y, rotation: (index * 2.399963) % (Math.PI * 2), scale: boulder.scale, room: home }];
  });
  // A forest's rivers are its own, which the woods part for: they are no pools of the floor
  const flows = kind === 'forest' ? strokes.filter((stroke) => stroke.pen === 'brush' && isFlowBrush(stroke.brush)) : [];
  const scenery = sketchScenery(flows.length > 0 ? strokes.filter((stroke) => !flows.includes(stroke)) : strokes, size);
  const forest = forestRivers(flows, size, scenery.islands);
  const flowing = floorWater(forest.rivers, forest.lakes);
  // What stands, stands on floor: a piece set down in the rock is left out.
  for (const piece of scenery.props) {
    const home = room(Math.floor(piece.x), Math.floor(piece.y));
    if (home !== null) props.push({ ...piece, room: home });
  }
  // A ring wound the other way is an island's shore: a point is in the water inside an odd number of rings
  const wet = (p: SheetPoint): boolean => [scenery.water.map((pool) => pool.outline), flowing].some((rings) => rings.filter((ring) => insideOutline(p, ring)).length % 2 === 1);
  const plan: DungeonFloor = {
    rooms, doors, props,
    trees: scenery.trees,
    columns: scenery.columns.filter((column) => room(Math.floor(column.x), Math.floor(column.y)) !== null),
    rubble: [], cracks: [], water: scenery.water, roads: sketchRoads(strokes), bridges: sketchBridges(strokes),
    waterCells: rooms.flatMap((each) => each.cells ?? []).filter((cell) => wet({ x: cell.x + 0.5, y: cell.y + 0.5 })), stairs: [],
    terrain: sketchTerrain(strokes, size, rooms.flatMap((each) => each.cells ?? []), room, kind === 'cavern' || kind === 'forest'), growth: [],
    ...((kind === 'cavern' || kind === 'forest') && { cave: { lane: [], heights: rooms.map(() => 0), faults: [], basins: [], streams: [], dams: [] } }),
    ...(kind === 'forest' && { forest: true as const }),
    ...(forest.rivers.length > 0 && { rivers: forest.rivers, lakes: forest.lakes }),
    ...(house && { walls: 'edges' as const }),
  };
  return {
    version: DUNGEON_GENERATOR_VERSION,
    seed: seedOf(strokes),
    theme: kind,
    tags: [],
    floors: [plan],
    frame: { x: 0, y: 0, w: size.columns, h: size.rows },
  };
}
