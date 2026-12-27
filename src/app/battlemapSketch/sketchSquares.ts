import type { CellPoint } from '../dungeons/model';
import type { SketchStroke } from './sketchInks';
import { coveredSquares, crossedSquares, type SheetSize } from './sketchRaster';

/**
 * The squares a mark fills where it fills squares: those a line painted by squares passes, else
 * those a drawn shape covers, else those its line passes (a dot's one square, a trench along a line).
 */
export function markSquares(stroke: SketchStroke, size: SheetSize): CellPoint[] {
  const covered = !stroke.cells && stroke.points.length >= 3 ? coveredSquares(stroke.points, size) : [];
  return covered.length > 0 ? covered : crossedSquares(stroke.points, size);
}

/** A square's outline. */
export const squareRing = ({ x, y }: CellPoint): CellPoint[] => [{ x, y }, { x: x + 1, y }, { x: x + 1, y: y + 1 }, { x, y: y + 1 }];
