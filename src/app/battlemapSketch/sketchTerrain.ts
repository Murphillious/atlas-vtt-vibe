import type { CellPoint, DungeonTerrain, TerrainKind } from '../dungeons/model';
import { draft } from '../dungeons/terrain/catalog';
import type { SketchBrush, SketchStroke } from './sketchInks';
import type { SheetSize } from './sketchRaster';
import { markSquares } from './sketchSquares';

/** The generator's terrain each height brush lays: a dais is a platform a step up, a pit a drop. */
const TERRAIN_OF: Partial<Record<SketchBrush, TerrainKind>> = { dais: 'platform', pit: 'pit' };

const keyOf = (c: CellPoint): string => `${c.x},${c.y}`;

/**
 * What a sketch's dais and pit marks lay on the floor: a piece of the generator's terrain per mark
 * and room it lies in, on the squares of floor the mark fills. `roomAt` names the room a square
 * is floor of. A square holds one piece, the first drawn.
 */
export function sketchTerrain(strokes: readonly SketchStroke[], size: SheetSize, roomAt: (x: number, y: number) => number | null): DungeonTerrain[] {
  const terrain: DungeonTerrain[] = [];
  const taken = new Set<string>();
  for (const stroke of strokes) {
    const kind = stroke.pen === 'brush' && stroke.brush ? TERRAIN_OF[stroke.brush] : undefined;
    if (!kind || stroke.points.length === 0) continue;
    const byRoom = new Map<number, CellPoint[]>();
    for (const cell of markSquares(stroke, size)) {
      const room = roomAt(cell.x, cell.y);
      if (room === null || taken.has(keyOf(cell))) continue;
      taken.add(keyOf(cell));
      byRoom.set(room, [...(byRoom.get(room) ?? []), cell]);
    }
    for (const [room, cells] of byRoom) terrain.push({ id: terrain.length, ...draft(kind, room, cells) });
  }
  return terrain;
}
