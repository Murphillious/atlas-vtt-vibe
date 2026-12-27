import type { CellDir, CellPoint, DrawnTerrain, DungeonTerrain, TerrainKind } from '../dungeons/model';
import { intersectRings, lineRings, subtractRings, unionRings } from '../dungeons/render/clipShapes';
import { pointInPolygon, signedArea2 } from '../dungeons/render/geometry';
import { draft, type DraftOptions } from '../dungeons/terrain/catalog';
import type { SketchBrush, SketchStroke } from './sketchInks';
import { closes, markShape, type MarkShape } from './sketchBrushes';
import { crossedSquares, type SheetSize } from './sketchRaster';
import { squareRing } from './sketchSquares';

/** What a height brush lays: the generator's terrain, what it is made of, and for a drop what lies below. */
interface Laid {
  kind: TerrainKind;
  make: DrawnTerrain['make'] | 'theme';
  bottom?: NonNullable<DrawnTerrain['bottom']>;
  options?: DraftOptions;
  /** Half the breadth of one drawn as a line, in squares: a trench is a square wide, a ravine wider. */
  half: number;
  /** A flight of steps over the mark's box, of this. */
  steps?: NonNullable<DrawnTerrain['steps']>['of'];
}

/**
 * The brushes that change the floor's height. Raised ground is the theme's own (slabs in a built
 * place, a rise in the ground in a cave or a forest) and a stone platform slabs anywhere; an island
 * is ground with its edge drawn, so it reads as land standing out of the water. A pit has a bottom
 * (of earth, of dressed stone, or far down in the dark); a hole has none.
 */
const STEPS: DraftOptions = { name: 'dungeon.steps', traits: { elevation: 0 } };

const LAID: Partial<Record<SketchBrush, Laid>> = {
  dais: { kind: 'platform', make: 'theme', half: 0.5 },
  platform: { kind: 'platform', make: 'stone', half: 0.5 },
  island: { kind: 'platform', make: 'earth', half: 0.5 },
  pit: { kind: 'pit', make: 'earth', bottom: 'pit', half: 0.5 },
  stonePit: { kind: 'pit', make: 'stone', bottom: 'pit', half: 0.5 },
  darkPit: { kind: 'pit', make: 'earth', bottom: 'deep', half: 0.5 },
  stoneSteps: { kind: 'platform', make: 'stone', half: 0.5, steps: 'stone', options: STEPS },
  woodSteps: { kind: 'platform', make: 'stone', half: 0.5, steps: 'wood', options: STEPS },
  earthSteps: { kind: 'platform', make: 'earth', half: 0.5, steps: 'earth', options: STEPS },
  hole: { kind: 'pit', make: 'earth', bottom: 'void', half: 0.75, options: { name: 'dungeon.terrain.chasm', traits: { hazard: 'chasm' } } },
};

/** A dot's shape, and the corners its round outline has. */
const DOT_RADIUS = 0.45;
const DOT_POINTS = 16;

/** The outline a mark has as a shape of its own: its squares where painted by squares, a band along a long line, the shape drawn, or a dot. */
function ringsOf(stroke: SketchStroke, shape: MarkShape, half: number, size: SheetSize): CellPoint[][] {
  if (stroke.cells) return unionRings(crossedSquares(stroke.points, size).map(squareRing));
  if (shape.row && !closes(stroke.points)) return lineRings(stroke.points, half);
  if (shape.reach > DOT_RADIUS && stroke.points.length >= 3) return unionRings([stroke.points.map((p) => ({ x: p.x, y: p.y }))]);
  const c = shape.at[0];
  return c ? [Array.from({ length: DOT_POINTS }, (_, k) => ({ x: c.x + Math.cos((k / DOT_POINTS) * Math.PI * 2) * DOT_RADIUS, y: c.y + Math.sin((k / DOT_POINTS) * Math.PI * 2) * DOT_RADIUS }))] : [];
}

/**
 * A flight of steps as a mark draws it: the mark's box, its treads across the longer side, or
 * across the shorter where the mark is turned, which gives a flight wider than it is long. It leads
 * up from where the mark began towards its far end, or down that way where the mark says so.
 */
function flightOf(stroke: SketchStroke): { ring: CellPoint[]; down: CellDir } | null {
  const first = stroke.points[0];
  if (!first) return null;
  const xs = stroke.points.map((p) => p.x);
  const ys = stroke.points.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  if (x1 - x0 < MIN_FLIGHT && y1 - y0 < MIN_FLIGHT) return null;
  const far = stroke.points.reduce((best, p) => (Math.hypot(p.x - first.x, p.y - first.y) > Math.hypot(best.x - first.x, best.y - first.y) ? p : best), first);
  // The flight runs along the mark's longer side, or across it where the mark is turned
  const wide = (x1 - x0 >= y1 - y0) !== (stroke.turn === true);
  const up = (wide ? far.x >= first.x : far.y >= first.y) !== (stroke.flip === true) ? 1 : -1;
  // A line has no breadth: its flight is a square wide
  const [w, h] = [Math.max(x1 - x0, 1), Math.max(y1 - y0, 1)];
  const [x, y] = [(x0 + x1 - w) / 2, (y0 + y1 - h) / 2];
  return { ring: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }], down: wide ? { x: -up as 1 | -1, y: 0 } : { x: 0, y: -up as 1 | -1 } };
}

/** The least a flight's longer side is, in squares: a dot is no steps. */
const MIN_FLIGHT = 0.5;

const inRings = (rings: readonly CellPoint[][], x: number, y: number): boolean => rings.filter((ring) => pointInPolygon(ring, x, y)).length % 2 === 1;

const areaOf = (rings: readonly CellPoint[][]): number => Math.abs(rings.reduce((sum, ring) => sum + signedArea2(ring), 0)) / 2;

/**
 * What a sketch's height marks lay on the floor: a piece of the generator's terrain per mark, in the
 * shape it was drawn, on the floor only. `cells` are the floor's squares and `roomAt` names the room
 * a square is floor of; a theme whose floor is natural (`natural`) raises ground as a rise, a built
 * one as slabs. A raised piece drawn within another stands a step higher, so rises nest as the
 * contours of a hill; the lower are drawn first.
 */
export function sketchTerrain(strokes: readonly SketchStroke[], size: SheetSize, cells: readonly CellPoint[], roomAt: (x: number, y: number) => number | null, natural: boolean): DungeonTerrain[] {
  const floor = unionRings(cells.map(squareRing));
  const pieces: { laid: Laid; rings: CellPoint[][]; cells: CellPoint[]; room: number; down?: CellDir }[] = [];
  for (const stroke of strokes) {
    const laid = stroke.pen === 'brush' && stroke.brush ? LAID[stroke.brush] : undefined;
    if (!laid || stroke.points.length === 0) continue;
    const flight = laid.steps ? flightOf(stroke) : null;
    if (laid.steps && !flight) continue;
    // Steps keep their box whole, so their treads stay even: the others lie on the floor only
    const rings = flight ? [flight.ring] : intersectRings(ringsOf(stroke, markShape(stroke.points), laid.half, size), floor);
    const first = rings[0]?.[0];
    if (!first) continue;
    const within = cells.filter((c) => inRings(rings, c.x + 0.5, c.y + 0.5));
    // A shape smaller than a square fills none: it lies on the one it was drawn in
    const at = within[0] ?? cells.find((c) => c.x === Math.floor(first.x) && c.y === Math.floor(first.y)) ?? cells.find((c) => Math.hypot(c.x + 0.5 - first.x, c.y + 0.5 - first.y) < 1.5);
    const room = at ? roomAt(at.x, at.y) : null;
    if (!at || room === null) continue;
    pieces.push({ laid, rings, cells: within.length > 0 ? within : [at], room, ...(flight && { down: flight.down }) });
  }
  const raised = pieces.filter((piece) => piece.laid.kind === 'platform' && !piece.laid.steps);
  // The map draws raised floors over what lies in the floor: a drop dug into one is cut out of it, to show
  const drops = pieces.filter((piece) => piece.laid.kind === 'pit').flatMap((piece) => piece.rings);
  if (drops.length > 0) for (const piece of raised) piece.rings = subtractRings(piece.rings, drops);
  const tier = (piece: (typeof pieces)[number]): number => {
    const p = piece.rings[0]![0]!;
    return 1 + raised.filter((other) => other.rings.length > 0 && other !== piece && areaOf(other.rings) > areaOf(piece.rings) && inRings(other.rings, p.x, p.y)).length;
  };
  return pieces
    .filter((piece) => piece.rings.length > 0)
    .map((piece) => ({ piece, elevation: piece.laid.kind === 'platform' && !piece.laid.steps ? tier(piece) : null }))
    // Rises from the lowest up, then the steps that climb them, so a flight lies over the edge it crosses
    .sort((a, b) => (a.elevation ?? (a.piece.laid.steps ? Infinity : 0)) - (b.elevation ?? (b.piece.laid.steps ? Infinity : 0)))
    .map(({ piece, elevation }, id): DungeonTerrain => {
      const { laid } = piece;
      const make = laid.make === 'theme' ? (natural ? 'earth' : 'stone') : laid.make;
      const options: DraftOptions = { ...laid.options, traits: { ...laid.options?.traits, ...(elevation !== null && { elevation }) } };
      return { id, ...draft(laid.kind, piece.room, piece.cells, options), drawn: { rings: piece.rings, make, ...(laid.bottom && { bottom: laid.bottom }), ...(laid.steps && piece.down && { steps: { down: piece.down, of: laid.steps } }) } };
    });
}
