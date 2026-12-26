import { SKETCH_CANVAS, SKETCH_CELL_PX } from './sketchInks';

/** The sheet's colours: dark, so every pen's ink reads on it. */
const PAPER = '#1f2428';
const GRID = 'rgba(255, 255, 255, 0.14)';
const EDGE = 'rgba(255, 255, 255, 0.3)';

/**
 * The sheet a battlemap is sketched on: 16:9, dark, with its squares drawn faintly and the
 * outermost ring of squares marked, since the map's walls need that room.
 */
export function sketchPaper(): ImageBitmap {
  const width = SKETCH_CANVAS.columns * SKETCH_CELL_PX;
  const height = SKETCH_CANVAS.rows * SKETCH_CELL_PX;
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not draw the sketch sheet: no 2D canvas.');
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = GRID;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let column = 1; column < SKETCH_CANVAS.columns; column++) {
    ctx.moveTo(column * SKETCH_CELL_PX + 0.5, 0);
    ctx.lineTo(column * SKETCH_CELL_PX + 0.5, height);
  }
  for (let row = 1; row < SKETCH_CANVAS.rows; row++) {
    ctx.moveTo(0, row * SKETCH_CELL_PX + 0.5);
    ctx.lineTo(width, row * SKETCH_CELL_PX + 0.5);
  }
  ctx.stroke();
  ctx.strokeStyle = EDGE;
  ctx.setLineDash([12, 10]);
  ctx.strokeRect(SKETCH_CELL_PX + 0.5, SKETCH_CELL_PX + 0.5, width - 2 * SKETCH_CELL_PX, height - 2 * SKETCH_CELL_PX);
  return canvas.transferToImageBitmap();
}
