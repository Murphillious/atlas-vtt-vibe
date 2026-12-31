import type { App } from 'obsidian';
import { annotationIndex } from '../annotations/annotationHit';
import { annotationList } from '../annotations/annotationList';
import { sweepChange } from '../annotations/eraseSweep';
import { levelObjects } from '../levels/levelObjects';
import type { SheetPoint } from './sketchInks';
import { drawnScene, sketchStateOf } from './sketchState';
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

/**
 * What the eraser does on the players' picture at the world point `at`, within `reach` world
 * pixels: every line of the sketch that comes that near goes whole, or, with the eraser's switch
 * off, only what lies within that round brush is rubbed out and the rest of each line stays
 * (the Draw tool's own cut, `sweepChange`).
 */
export function eraseSketchAt(app: App, at: SheetPoint, reach: number): void {
  const sketch = sketchStateOf(app).get();
  const view = sketch && !sketch.busy ? viewShowing(app, drawnScene(sketch)) : null;
  const state = view?.getStore().getState();
  const cell = state?.grid?.size ?? 0;
  if (!sketch || !view || !state || !(cell > 0)) return;
  const place = { x: at.x / cell, y: at.y / cell };
  const hit = drawnStrokes(view).filter((stroke) => lineNear(stroke.points, place, reach / cell)).map((stroke) => stroke.id);
  if (hit.length === 0) return;
  if (sketch.eraseWhole) {
    state.removeObjects(hit);
    return;
  }
  const lines = annotationList(levelObjects(state)).filter((annotation) => hit.includes(annotation.id));
  const change = sweepChange(annotationIndex(lines), { points: [at], radius: reach }, false);
  if (change && change.removed.length > 0) state.replaceDrawings(change.removed, change.added);
}
