import type { App } from 'obsidian';
import type { DrawLook, DrawShapeMode } from '../online/protocol/draw';
import { presentedSceneOf } from '../services/presentedScene';
import type { SketchAct, SketchBoard } from '../tableStream/streamProtocol';
import { finishSketch } from './finishSketch';
import { eraseSketchAt } from './sketchErase';
import { sketchInk, type SheetPoint } from './sketchInks';
import { cancelSketch, setSketchBrush, setSketchDisplay, setSketchKind, setSketchLook, setSketchPen, setSketchSize, setSketchTool, undoSketchStroke } from './sketchSession';
import { backToSketch, keepSketchMap } from './sketchPreview';
import { sketchStateOf, type RunningSketch } from './sketchState';

/** The sketch players are shown: the one under way, while its scratch scene or the map made of it is the presented one. */
function tableSketch(app: App): RunningSketch | null {
  const sketch = sketchStateOf(app).get();
  const shown = presentedSceneOf(app).get()?.filePath;
  return sketch && shown !== undefined && (shown === sketch.scenePath || shown === sketch.preview?.scenePath) ? sketch : null;
}

/** The ink a press on the players' picture draws in while a sketch is drawn on it; null while none is, its map is being made, or its map is shown. */
export function tableSketchLook(app: App): DrawLook | null {
  const sketch = tableSketch(app);
  return sketch && !sketch.busy && !sketch.preview ? { colour: sketchInk(sketch.pen, sketch.brush), size: 'm' } : null;
}

/** What a press on the players' picture draws in the sketch's tool: a line by hand, a straight one or a square. */
export function tableSketchShape(app: App): DrawShapeMode {
  const tool = tableSketch(app)?.tool;
  return tool === 'line' ? 'line' : tool === 'square' ? 'rectangle' : 'pen';
}

/** What a press on the players' picture takes away while the sketch's eraser is in hand; null while it draws. */
export function tableSketchEraser(app: App): ((at: SheetPoint, reach: number) => void) | null {
  return tableSketchLook(app) !== null && tableSketch(app)?.tool === 'eraser' ? (at, reach) => eraseSketchAt(app, at, reach) : null;
}

/** The sketch for a board's page: how it stands, every change of that, and what the page's buttons do. */
export function sketchBoardLink(app: App): { state(): SketchBoard; onChange(listener: () => void): () => void; act(act: SketchAct): void } {
  return {
    state: () => {
      const sketch = tableSketch(app);
      return { on: sketch !== null, kind: sketch?.kind ?? 'cavern', look: sketch?.look ?? 'print', size: sketch?.size ?? 'medium', display: sketch?.display ?? '55', tool: sketch?.tool ?? 'free', pen: sketch?.pen ?? 'wall', brush: sketch?.brush ?? 'foliage', busy: sketch?.busy ?? false, preview: sketch?.preview != null };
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
      if (act.do === 'kind') setSketchKind(app, act.value);
      else if (act.do === 'look') setSketchLook(app, act.value);
      else if (act.do === 'display') setSketchDisplay(app, act.value);
      else if (act.do === 'size') setSketchSize(app, act.value);
      else if (act.do === 'pen') setSketchPen(app, act.value);
      else if (act.do === 'brush') setSketchBrush(app, act.value);
      else if (act.do === 'tool') setSketchTool(app, act.value);
      else if (act.do === 'undo') undoSketchStroke(app);
      else if (act.do === 'done') void finishSketch(app);
      else if (act.do === 'back') void backToSketch(app);
      else if (act.do === 'keep') void keepSketchMap(app);
      else void cancelSketch(app);
    },
  };
}
