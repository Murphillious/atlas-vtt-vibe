/**
 * A battlemap sketch (Atlas VTT (Vibe)): the GM or the table draws walls, rocks and openings on a
 * 16:9 sheet, and the dungeon generator's renderer draws the map from it. What a line means is
 * told by its ink, so a mouse in the GM's view and a pen on the board draw the same sketch.
 */

/** What the finished map is: a cave (organic walls) or a building (straight walls on the grid lines). */
export type SketchKind = 'cave' | 'building';

/** What a line means: a wall, a rock, an open passage or a door. */
export type SketchPen = 'wall' | 'rock' | 'opening' | 'door';

export const SKETCH_KINDS: readonly SketchKind[] = ['cave', 'building'];
export const SKETCH_PENS: readonly SketchPen[] = ['wall', 'rock', 'opening', 'door'];

/** The sheet a sketch is drawn on, in squares: 16:9, as a widescreen display shows it whole. */
export const SKETCH_CANVAS = { columns: 32, rows: 18 } as const;

/** Pixels a square of the sheet has. */
export const SKETCH_CELL_PX = 70;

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

export const isSketchKind = (value: unknown): value is SketchKind => value === 'cave' || value === 'building';
export const isSketchPen = (value: unknown): value is SketchPen => value === 'wall' || value === 'rock' || value === 'opening' || value === 'door';
