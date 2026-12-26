/**
 * A battlemap sketch (Atlas VTT (Vibe)): the GM or the table draws walls, rocks and openings on a
 * 16:9 sheet, and the dungeon generator's renderer draws the map from it. What a line means is
 * told by its ink, so a mouse in the GM's view and a pen on the board draw the same sketch.
 */

/** What the finished map is: a cave (organic walls) or a building (straight walls on the grid lines). */
export type SketchKind = 'cave' | 'building';

/** What a line means: a wall, a rock, an open passage or a door. */
export type SketchPen = 'wall' | 'rock' | 'opening' | 'door';

/** How a press draws: a line that follows the hand, a straight one, a square from corner to corner, or none (it takes the line under it away). */
export type SketchTool = 'free' | 'line' | 'square' | 'eraser';

export const SKETCH_TOOLS: readonly SketchTool[] = ['free', 'line', 'square', 'eraser'];

export const SKETCH_KINDS: readonly SketchKind[] = ['cave', 'building'];
export const SKETCH_PENS: readonly SketchPen[] = ['wall', 'rock', 'opening', 'door'];

/** How many squares the sheet has: fewer and larger ones for a skirmish in one room, more and smaller ones for a wider place. */
export type SketchSize = 'small' | 'medium' | 'large';

export const SKETCH_SIZES: readonly SketchSize[] = ['small', 'medium', 'large'];

/** The sheet of each size, in squares: always 16:9, as a widescreen display shows it whole. */
export const SKETCH_SHEETS: Readonly<Record<SketchSize, { readonly columns: number; readonly rows: number }>> = {
  small: { columns: 16, rows: 9 },
  medium: { columns: 32, rows: 18 },
  large: { columns: 48, rows: 27 },
};

/** The sheet's picture in pixels, whatever its size: every size's squares are whole pixels of it, so a line keeps its place when the size changes. */
export const SKETCH_SHEET_PX = { width: 3360, height: 1890 } as const;

/** Pixels a square of the sheet has at `size`. */
export const sketchCellPx = (size: SketchSize): number => SKETCH_SHEET_PX.width / SKETCH_SHEETS[size].columns;

/** Each pen's ink: ones the table's pencil has, so a board needs no new colours. */
export const SKETCH_INKS: Readonly<Record<SketchPen, string>> = {
  wall: '#ffffff',
  rock: '#e0ac00',
  opening: '#08b94e',
  door: '#e93147',
};

/** The pen that draws in `colour`, or null for an ink no pen has. */
export function penOfInk(colour: string): SketchPen | null {
  const ink = colour.toLowerCase();
  return SKETCH_PENS.find((pen) => SKETCH_INKS[pen] === ink) ?? null;
}

/** A point of the sheet, in squares. */
export interface SheetPoint {
  x: number;
  y: number;
}

/** One line of a sketch, in squares of the sheet. */
export interface SketchStroke {
  pen: SketchPen;
  points: readonly SheetPoint[];
}

export const isSketchSize = (value: unknown): value is SketchSize => value === 'small' || value === 'medium' || value === 'large';
export const isSketchTool = (value: unknown): value is SketchTool => value === 'free' || value === 'line' || value === 'square' || value === 'eraser';
export const isSketchKind = (value: unknown): value is SketchKind => value === 'cave' || value === 'building';
export const isSketchPen = (value: unknown): value is SketchPen => value === 'wall' || value === 'rock' || value === 'opening' || value === 'door';
