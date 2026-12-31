import type { App } from 'obsidian';
import type { DrawLook, DrawShapeMode } from '../online/protocol/draw';
import { presentedSceneOf } from '../services/presentedScene';
import type { SketchAct, SketchBoard } from '../tableStream/streamProtocol';
import { finishSketch, redrawSketchMap } from './finishSketch';
import { eraseSketchAt } from './sketchErase';
import { grabSketchAt, type SketchGrab } from './sketchMove';
import { SKETCH_GRID, sketchInk, type SheetPoint } from './sketchInks';
import { cancelSketch, setSketchBrush, setSketchDescend, setSketchEraseWhole, setSketchTurn, sketchLook, setSketchPen, setSketchTool, stepSketchGrid, undoSketchStroke } from './sketchSession';
import { backToSketch, keepSketchMap } from './sketchPreview';
import { sketchStateOf, type RunningSketch } from './sketchState';

/** The sketch players are shown: the one under way, while its scratch scene or the map made of it is the presented one. */
function tableSketch(app: App): RunningSketch | null {
  const sketch = sketchStateOf(app).get();
  const shown = presentedSceneOf(app).get()?.filePath;
  return sketch && shown !== undefined && (shown === sketch.scenePath || shown === sketch.preview?.scenePath) ? sketch : null;
}

/** The ink a press on the players' picture draws in while a sketch is drawn on it, on its sheet or on its map; null while none is or its map is being made. */
export function tableSketchLook(app: App): DrawLook | null {
  const sketch = tableSketch(app);
  if (!sketch || sketch.busy) return null;
  const { size, seeThrough, dash } = sketchLook(sketch);
  return { colour: sketchInk(sketch.pen, sketch.brush), size, ...(seeThrough && { seeThrough }), ...(dash && { dash }) };
}

/** What a press on the players' picture draws in the sketch's tool: a line by hand, a straight one, a square or a circle (the ellipse, which the glass holds to even sides). */
function tableSketchShape(app: App): DrawShapeMode {
  const tool = tableSketch(app)?.tool;
  return tool === 'line' ? 'line' : tool === 'square' ? 'rectangle' : tool === 'circle' ? 'ellipse' : 'pen';
}

/** What a press on the players' picture takes away while the sketch's eraser is in hand; null while it draws. */
function tableSketchEraser(app: App): ((at: SheetPoint, reach: number) => void) | null {
  return tableSketchLook(app) !== null && tableSketch(app)?.tool === 'eraser' ? (at, reach) => eraseSketchAt(app, at, reach) : null;
}

/** What a press on the players' picture takes hold of while the sketch's Move is in hand, to drag it; null while it draws or erases. */
function tableSketchMover(app: App): ((at: SheetPoint, reach: number) => SketchGrab | null) | null {
  return tableSketchLook(app) !== null && tableSketch(app)?.tool === 'move' ? (at, reach) => grabSketchAt(app, at, reach) : null;
}

/** What a press on the players' picture does while a sketch is drawn on it, for whoever hears the presses. */
export function tableSketchPresses(app: App): { shape(): DrawShapeMode; eraser(): ((at: SheetPoint, reach: number) => void) | null; mover(): ((at: SheetPoint, reach: number) => SketchGrab | null) | null } {
  return { shape: () => tableSketchShape(app), eraser: () => tableSketchEraser(app), mover: () => tableSketchMover(app) };
}

/** The sketch for a board's page: how it stands, every change of that, and what the page's buttons do. */
export function sketchBoardLink(app: App): { state(): SketchBoard; onChange(listener: () => void): () => void; act(act: SketchAct): void } {
  return {
    state: () => {
      const sketch = tableSketch(app);
      return { on: sketch !== null, grid: sketch?.grid ?? SKETCH_GRID.start, tool: sketch?.tool ?? 'free', whole: sketch?.eraseWhole ?? true, pen: sketch?.pen ?? 'wall', brush: sketch?.brush ?? 'foliage', descend: sketch?.descend ?? false, across: sketch?.turn ?? false, sheet: (sketch?.scenePath ?? '') !== '', busy: sketch?.busy ?? false, preview: sketch?.preview != null };
    },
    onChange: (listener) => {
      const stopSketch = sketchStateOf(app).subscribe(listener);
      const stopPresented = presentedSceneOf(app).onChange(listener);
      return () => {
        stopSketch();
        stopPresented();
      };
    },
    act: (act) => {
      if (tableSketch(app) === null) return;
      if (act.do === 'grid') stepSketchGrid(app, act.value === 'up' ? 1 : -1);
      else if (act.do === 'pen') setSketchPen(app, act.value);
      else if (act.do === 'brush') setSketchBrush(app, act.value);
      else if (act.do === 'tool') setSketchTool(app, act.value);
      else if (act.do === 'whole') setSketchEraseWhole(app, tableSketch(app)?.eraseWhole !== true);
      else if (act.do === 'descend') setSketchDescend(app, tableSketch(app)?.descend !== true);
      else if (act.do === 'turn') setSketchTurn(app, tableSketch(app)?.turn !== true);
      else if (act.do === 'undo') undoSketchStroke(app);
      else if (act.do === 'done') void (tableSketch(app)?.preview ? redrawSketchMap(app) : finishSketch(app));
      else if (act.do === 'back') void backToSketch(app);
      else if (act.do === 'keep') void keepSketchMap(app);
      // The map that is shown is not thrown away by a tap: the page offers no discard beside it
      else if (!tableSketch(app)?.preview) void cancelSketch(app);
    },
  };
}
