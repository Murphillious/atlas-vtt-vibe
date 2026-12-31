/**
 * A battlemap sketch (Atlas VTT (Vibe)): the GM or the table draws walls, rocks, scenery and openings on a
 * 16:9 sheet, and the dungeon generator's renderer draws the map from it. What a line means is
 * told by its ink, so a mouse in the GM's view and a pen on the board draw the same sketch.
 */

/**
 * What the finished map is, each one of the dungeon generator's themes: a fortress (walls of whole
 * squares of rock, on the grid lines), a mansion (thin walls on the squares' edges), a cavern (organic
 * walls) or a forest (glades in the woods).
 */
export type SketchKind = 'fortress' | 'mansion' | 'cavern' | 'forest';

/** What a line means: a wall, a rock, what the brush in hand sets down, an open passage or a door. */
export type SketchPen = 'wall' | 'rock' | 'brush' | 'opening' | 'door';

/** What the brush pen sets down: trees and bushes, water, the pieces the dungeon generator draws, and the floor's heights (a raised dais, a pit or trench, dry land in water). */
export const SKETCH_BRUSHES = ['foliage', 'water', 'river', 'stream', 'road', 'path', 'footBridge', 'woodBridge', 'stoneBridge', 'pillar', 'statue', 'fountain', 'well', 'campfire', 'stalagmites', 'crystals', 'mushrooms', 'dais', 'platform', 'island', 'pit', 'stonePit', 'darkPit', 'hole', 'stoneSteps', 'woodSteps', 'earthSteps'] as const;

/** The size of line that marks steps as turned across their mark. */
export const TURNED_SIZE = 'l';

/** The brushes that lay a flight of steps, which lead up the way they are drawn, or down with the steps switch. */
export const isStepsBrush = (brush: SketchBrush): boolean => brush === 'stoneSteps' || brush === 'woodSteps' || brush === 'earthSteps';

export type SketchBrush = (typeof SKETCH_BRUSHES)[number];

/** How a press draws: a line that follows the hand, a straight one, a square from corner to corner, a circle in the square dragged, paint that fills every square it passes, or none: it moves the line under it, or takes it away. */
export const SKETCH_TOOLS = ['free', 'line', 'square', 'circle', 'cells', 'move', 'eraser'] as const;

export type SketchTool = (typeof SKETCH_TOOLS)[number];

/** The tools that draw nothing: a pen taken up puts them down. */
export const drawsNothing = (tool: SketchTool): boolean => tool === 'eraser' || tool === 'move';

export const SKETCH_KINDS: readonly SketchKind[] = ['fortress', 'mansion', 'cavern', 'forest'];
export const SKETCH_PENS: readonly SketchPen[] = ['wall', 'rock', 'brush', 'opening', 'door'];

/** The display the map is made for: a 16:9 one of this many inches across its diagonal, which the sheet fills. */
export const SKETCH_DISPLAYS = ['32', '43', '50', '55', '65'] as const;

export type SketchDisplay = (typeof SKETCH_DISPLAYS)[number];

/** How large a square is on the display, in inches: an inch for miniatures, and a quarter inch more or less at a step. */
export const SKETCH_GRID = { start: 1, step: 0.25, least: 0.5, most: 3 } as const;

/** How wide a 16:9 display's picture is, in inches. */
const displayWidth = (display: SketchDisplay): number => (Number(display) * 16) / Math.hypot(16, 9);

/** A sheet in squares; its rows need not be whole (a 43 inch display is not a whole number of inches high). */
export interface SketchSheet {
  readonly columns: number;
  readonly rows: number;
}

/**
 * The sheet that fills a display with squares of `grid` inches, always 16:9 as a widescreen display
 * shows it whole: 48 × 27 squares of an inch on 55 inches. Its columns are whole, so a square is
 * the asked size as near as that comes: within a hundredth of an inch at 48 columns.
 */
export function sketchSheet(display: SketchDisplay, grid: number): SketchSheet {
  const columns = Math.max(1, Math.round(displayWidth(display) / grid));
  return { columns, rows: (columns * 9) / 16 };
}

/** The square size a step up (`by` 1) or down (-1) from `grid`, within what a sheet can have. */
export const steppedGrid = (grid: number, by: 1 | -1): number => Math.min(SKETCH_GRID.most, Math.max(SKETCH_GRID.least, Math.round(grid / SKETCH_GRID.step + by) * SKETCH_GRID.step));

/** The sheet's picture in pixels, whatever its squares: a line keeps its place on it when they change. */
export const SKETCH_SHEET_PX = { width: 3360, height: 1890 } as const;

/** Pixels a square of the sheet has. */
export const sketchCellPx = (display: SketchDisplay, grid: number): number => SKETCH_SHEET_PX.width / sketchSheet(display, grid).columns;

/** The widest a finished map is drawn, in pixels, and the fewest a square of it has: a sheet of many squares gets smaller ones, so its picture stays one a GPU holds. */
const MAP_PX = { widest: 7200, least: 64, most: 150 } as const;

/** Pixels a square of the finished map has. */
export const sketchMapCellPx = (sheet: SketchSheet): number => Math.min(MAP_PX.most, Math.max(MAP_PX.least, Math.floor(MAP_PX.widest / sheet.columns)));

/** Each pen's ink: ones the table's pencil has, so a board needs no new colours. */
export const SKETCH_INKS: Readonly<Record<SketchPen, string>> = {
  wall: '#ffffff',
  rock: '#e0ac00',
  brush: '#08b94e',
  opening: '#086ddd',
  door: '#e93147',
};

/** Each brush's ink, which says on the sheet what a mark sets down; the brush pen's own is its first brush's. */
export const SKETCH_BRUSH_INKS: Readonly<Record<SketchBrush, string>> = {
  foliage: SKETCH_INKS.brush,
  water: '#53dfdd',
  river: '#3a86ff',
  stream: '#90e0ef',
  road: '#bc6c25',
  path: '#dda15e',
  footBridge: '#a47148',
  woodBridge: '#8a5a44',
  stoneBridge: '#adb5bd',
  pillar: '#9aa5b1',
  statue: '#a882ff',
  fountain: '#00b0f0',
  well: '#5c7cfa',
  campfire: '#fb7a24',
  stalagmites: '#c69c6d',
  crystals: '#fa99cd',
  mushrooms: '#b5d33d',
  dais: '#e6c9a8',
  platform: '#cfd8dc',
  island: '#7fb069',
  pit: '#6b7280',
  stonePit: '#8d99ae',
  darkPit: '#4a4e69',
  hole: '#22223b',
  stoneSteps: '#b08968',
  woodSteps: '#9c6644',
  earthSteps: '#7f5539',
};

/** The ink `pen` draws in, with `brush` in hand. */
export const sketchInk = (pen: SketchPen, brush: SketchBrush): string => (pen === 'brush' ? SKETCH_BRUSH_INKS[brush] : SKETCH_INKS[pen]);

/** What a line in `colour` means: its pen, and for the brush pen its brush; null for an ink the sketch has none of. */
export function markOfInk(colour: string): { pen: SketchPen; brush?: SketchBrush } | null {
  const ink = colour.toLowerCase();
  const brush = SKETCH_BRUSHES.find((each) => SKETCH_BRUSH_INKS[each] === ink);
  if (brush) return { pen: 'brush', brush };
  const pen = SKETCH_PENS.find((each) => SKETCH_INKS[each] === ink);
  return pen ? { pen } : null;
}

/** A point of the sheet, in squares. */
export interface SheetPoint {
  x: number;
  y: number;
}

/** One line of a sketch, in squares of the sheet. */
export interface SketchStroke {
  pen: SketchPen;
  /** The brush pen's brush. */
  brush?: SketchBrush;
  /** Painted by squares: it fills every square it passes, whatever its shape. */
  cells?: true;
  /** Steps that lead down the way they were drawn. */
  flip?: true;
  /** Steps that run across the shorter side of their mark: a flight wider than it is long. */
  turn?: true;
  points: readonly SheetPoint[];
}

export const isSketchTool = (value: unknown): value is SketchTool => SKETCH_TOOLS.some((tool) => tool === value);
export const isSketchPen = (value: unknown): value is SketchPen => value === 'wall' || value === 'rock' || value === 'brush' || value === 'opening' || value === 'door';
export const isSketchBrush = (value: unknown): value is SketchBrush => SKETCH_BRUSHES.some((brush) => brush === value);
