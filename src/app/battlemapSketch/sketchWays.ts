import type { CellPoint, DungeonLake, DungeonRiver, DungeonRoad } from '../dungeons/model';
import { lineRings } from '../dungeons/render/clipShapes';
import { resampled } from '../dungeons/render/vertical/runs';
import type { SheetPoint, SketchBrush, SketchStroke } from './sketchInks';
import type { SheetSize } from './sketchRaster';

/**
 * The brushes that lay a way along the line drawn: a river and a stream of water, a cart road and
 * a footpath. Half a river's breadth and a stream's, and a road's and a path's width, in squares.
 */
const FLOW_HALF = { river: 1, stream: 0.3 } as const;
const ROAD_WIDTH = { road: 2, path: 0.9 } as const;

type FlowBrush = keyof typeof FLOW_HALF;
type RoadBrush = keyof typeof ROAD_WIDTH;

export const isFlowBrush = (brush: SketchBrush | undefined): brush is FlowBrush => brush === 'river' || brush === 'stream';
const isRoadBrush = (brush: SketchBrush | undefined): brush is RoadBrush => brush === 'road' || brush === 'path';

/** How far apart a way's points lie before they are rounded, in squares: a hand's tremor is shorter, a bend it meant longer. */
const WAY_STEP = 0.75;
/** The shortest line that is a way, in squares. */
const MIN_WAY = 0.5;

/** A line drawn by hand as a way runs: its tremor gone and its corners rounded (each cut twice, as Chaikin does), its ends where they were drawn. */
export function wayLine(points: readonly SheetPoint[]): CellPoint[] {
  let line = resampled(points.map((p) => ({ x: p.x, y: p.y })), WAY_STEP);
  for (let round = 0; round < 2 && line.length > 2; round++) {
    const cut: CellPoint[] = [line[0]!];
    for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [line[i]!, line[i + 1]!];
      cut.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
    }
    cut.push(line[line.length - 1]!);
    line = cut;
  }
  return line;
}

const lengthOf = (points: readonly SheetPoint[]): number => points.reduce((sum, p, i) => (i === 0 ? 0 : sum + Math.hypot(p.x - points[i - 1]!.x, p.y - points[i - 1]!.y)), 0);

/** The water of a river or a stream along its line, as outlines; none for a mark too short to flow anywhere. */
export function flowWater(points: readonly SheetPoint[], brush: FlowBrush): CellPoint[][] {
  return lengthOf(points) < MIN_WAY ? [] : lineRings(wayLine(points), FLOW_HALF[brush]);
}

/** The roads and footpaths of a sketch: a cart road two squares wide with its ruts, a footpath under one. */
export function sketchRoads(strokes: readonly SketchStroke[]): DungeonRoad[] {
  return strokes.flatMap((stroke): DungeonRoad[] => {
    const brush = stroke.pen === 'brush' ? stroke.brush : undefined;
    if (!isRoadBrush(brush) || lengthOf(stroke.points) < MIN_WAY) return [];
    return [{ points: wayLine(stroke.points), width: ROAD_WIDTH[brush], ruts: brush === 'road' }];
  });
}

/** How far apart a Forest river's points lie, as the generator's do; how near the sheet's edge an end runs on off the map, and how far it runs on; the corners of the round water an end within the map has. In squares. */
const RIVER_STEP = 0.25;
const EDGE_REACH = 1.5;
const RUN_ON = 5;
const END_POINTS = 16;

/**
 * A forest sketch's rivers and streams as a Forest's own, which its woods part for: each runs
 * through the trees wherever its line was drawn, and an end drawn at the sheet's edge runs on off
 * the map. An end within the map is round, a lake as small as the river is wide. `islands` lie dry in them.
 */
export function forestRivers(strokes: readonly SketchStroke[], size: SheetSize, islands: readonly CellPoint[][]): { rivers: DungeonRiver[]; lakes: DungeonLake[] } {
  const rivers: DungeonRiver[] = [];
  const lakes: DungeonLake[] = [];
  const atEdge = (p: CellPoint): boolean => p.x < EDGE_REACH || p.y < EDGE_REACH || p.x > size.columns - EDGE_REACH || p.y > size.rows - EDGE_REACH;
  for (const stroke of strokes) {
    const brush = stroke.pen === 'brush' ? stroke.brush : undefined;
    if (!isFlowBrush(brush) || lengthOf(stroke.points) < MIN_WAY) continue;
    const line = wayLine(stroke.points);
    const half = FLOW_HALF[brush];
    for (const [end, next] of [[line[0]!, line[1]!], [line[line.length - 1]!, line[line.length - 2]!]] as const) {
      const len = Math.hypot(end.x - next.x, end.y - next.y) || 1;
      const on = { x: end.x + ((end.x - next.x) / len) * RUN_ON, y: end.y + ((end.y - next.y) / len) * RUN_ON };
      if (!atEdge(end)) lakes.push({ outline: Array.from({ length: END_POINTS }, (_, k) => ({ x: end.x + Math.cos((k / END_POINTS) * Math.PI * 2) * half, y: end.y + Math.sin((k / END_POINTS) * Math.PI * 2) * half })) });
      else if (end === line[0]) line.unshift(on);
      else line.push(on);
    }
    const points = resampled(line, RIVER_STEP);
    rivers.push({ points, widths: points.map(() => half * 2), bridges: [], drawn: true });
  }
  if (rivers[0] && islands.length > 0) rivers[0].islands = islands.map((island) => island.map((p) => ({ x: p.x, y: p.y })));
  return { rivers, lakes };
}
