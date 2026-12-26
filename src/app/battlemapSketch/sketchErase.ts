import type { App } from 'obsidian';
import type { SheetPoint } from './sketchInks';
import { sketchStateOf } from './sketchState';
import { drawnStrokes, viewShowing } from './sketchView';

/** Whether a line comes within `reach` of `at`, all in the same unit. */
export function lineNear(points: readonly SheetPoint[], at: SheetPoint, reach: number): boolean {
  const first = points[0];
  if (!first) return false;
  if (points.length === 1) return Math.hypot(at.x - first.x, at.y - first.y) <= reach;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1]!;
    const b = points[index]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = dx * dx + dy * dy;
    const along = length === 0 ? 0 : Math.max(0, Math.min(1, ((at.x - a.x) * dx + (at.y - a.y) * dy) / length));
    if (Math.hypot(at.x - (a.x + along * dx), at.y - (a.y + along * dy)) <= reach) return true;
  }
  return false;
}

/** Takes away every line of the sketch within `reach` world pixels of the world point `at`: what the eraser does on the players' picture. */
export function eraseSketchAt(app: App, at: SheetPoint, reach: number): void {
  const sketch = sketchStateOf(app).get();
  const view = sketch && !sketch.busy && !sketch.preview ? viewShowing(app, sketch.scenePath) : null;
  const state = view?.getStore().getState();
  const cell = state?.grid?.size ?? 0;
  if (!view || !state || !(cell > 0)) return;
  const place = { x: at.x / cell, y: at.y / cell };
  const hit = drawnStrokes(view).filter((stroke) => lineNear(stroke.points, place, reach / cell)).map((stroke) => stroke.id);
  if (hit.length > 0) state.removeObjects(hit);
}
