import type { App } from 'obsidian';
import { abandonHistoryTransaction, beginHistoryTransaction, endHistoryTransaction } from '../stores/history';
import { lineNear } from './sketchErase';
import type { SheetPoint } from './sketchInks';
import { drawnScene, sketchStateOf } from './sketchState';
import { drawnStrokes, viewShowing } from './sketchView';

/** A line of the sketch a pointer holds: it follows the pointer, and is let go where it lies or put back. */
export interface SketchGrab {
  /** The pointer is at the world point `at` now. */
  to(at: SheetPoint): void;
  /** The pointer let go (`kept`), or was lost: the line then goes back where it was. One undo step, or none. */
  end(kept: boolean): void;
}

/**
 * Takes the line of the sketch nearest under the world point `at`, within `reach` world pixels:
 * what Move does on the players' picture. Of lines that lie over each other the one drawn last is
 * taken, as it lies on top. Null where no line is that near.
 */
export function grabSketchAt(app: App, at: SheetPoint, reach: number): SketchGrab | null {
  const sketch = sketchStateOf(app).get();
  const view = sketch && !sketch.busy ? viewShowing(app, drawnScene(sketch)) : null;
  const store = view?.getStore();
  const cell = store?.getState().grid?.size ?? 0;
  if (!view || !store || !(cell > 0)) return null;
  const place = { x: at.x / cell, y: at.y / cell };
  const held = drawnStrokes(view).filter((stroke) => lineNear(stroke.points, place, reach / cell)).pop();
  if (!held) return null;
  let moved = { x: 0, y: 0 };
  let open = false;
  const shift = (x: number, y: number): void => {
    if (x === moved.x && y === moved.y) return;
    if (!open) beginHistoryTransaction(store);
    open = true;
    store.getState().moveAnnotations([held.id], x - moved.x, y - moved.y);
    moved = { x, y };
  };
  return {
    to: (now) => shift(now.x - at.x, now.y - at.y),
    end: (kept) => {
      if (!open) return;
      if (kept) return endHistoryTransaction(store);
      shift(0, 0);
      abandonHistoryTransaction(store);
    },
  };
}
