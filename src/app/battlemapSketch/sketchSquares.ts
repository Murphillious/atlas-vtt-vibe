import type { CellPoint } from '../dungeons/model';

/** A square's outline. */
export const squareRing = ({ x, y }: CellPoint): CellPoint[] => [{ x, y }, { x: x + 1, y }, { x: x + 1, y: y + 1 }, { x, y: y + 1 }];
