import type { App } from 'obsidian';
import type { DrawToolChoices } from '../annotations/annotationTypes';
import type { DungeonStyleId } from '../dungeons/styleCatalog';
import type { ViewState } from '../types/viewState';
import type { SketchBrush, SketchDisplay, SketchKind, SketchPen, SketchSize, SketchTool } from './sketchInks';

/** A battlemap sketch under way: the scratch scene it is drawn on, what it becomes and the pen in hand. */
export interface RunningSketch {
  /** The scratch scene's map file. */
  readonly scenePath: string;
  /** The image of the sheet it is drawn on, which goes with the scratch scene. */
  readonly sheetPath: string;
  readonly kind: SketchKind;
  /** The look the map is drawn in: one of the dungeon generator's styles. */
  readonly look: DungeonStyleId;
  /** How many squares the sheet has. */
  readonly size: SketchSize;
  /** The display the map is made for, which the large sheet's squares are an inch on. */
  readonly display: SketchDisplay;
  readonly pen: SketchPen;
  /** What the brush pen sets down. */
  readonly brush: SketchBrush;
  /** How a press draws in that pen's ink, or that it erases. */
  readonly tool: SketchTool;
  /** The map is being made of it: nothing else may start. */
  readonly busy: boolean;
  /** The map made of it, shown to be kept or taken back: its scene, and the assets that go with it when it is taken back. Null while the sketch is drawn. */
  readonly preview: { readonly scenePath: string; readonly assetIds: readonly string[] } | null;
  /** The Draw tool's choices and the tool in hand before the sketch, which its end gives back. */
  readonly before: { drawTool: DrawToolChoices; tool: ViewState['activeTool'] } | null;
}

/**
 * The one sketch an app runs at a time, for whoever shows or steers it: the GM's bar, the board's
 * page, the pointers on the players' picture. It is no scene state: never saved and no undo step.
 */
export class SketchState {
  private sketch: RunningSketch | null = null;
  private readonly listeners = new Set<() => void>();

  readonly get = (): RunningSketch | null => this.sketch;

  set(sketch: RunningSketch | null): void {
    if (sketch === this.sketch) return;
    this.sketch = sketch;
    for (const listener of [...this.listeners]) listener();
  }

  /** Changes the sketch under way; nothing without one. */
  change(changes: Partial<Pick<RunningSketch, 'kind' | 'look' | 'size' | 'display' | 'pen' | 'brush' | 'tool' | 'busy' | 'preview'>>): void {
    if (this.sketch) this.set({ ...this.sketch, ...changes });
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
}

const states = new WeakMap<App, SketchState>();

export function sketchStateOf(app: App): SketchState {
  let state = states.get(app);
  if (!state) states.set(app, state = new SketchState());
  return state;
}
