import { SKETCH_SHEET_PX } from './sketchInks';

/** The sheet's colour: dark, so every pen's ink reads on it. */
const PAPER = '#1f2428';

/**
 * The sheet a battlemap is sketched on: 16:9, dark and plain. Its squares are the scene's own grid,
 * drawn over it, so they change with the sheet's size and the picture stays.
 */
export function sketchPaper(): ImageBitmap {
  const canvas = new OffscreenCanvas(SKETCH_SHEET_PX.width, SKETCH_SHEET_PX.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not draw the sketch sheet: no 2D canvas.');
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.transferToImageBitmap();
}
