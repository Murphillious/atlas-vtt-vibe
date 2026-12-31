import type { App } from 'obsidian';
import { annotationList } from '../annotations/annotationList';
import type { AtlasView } from '../atlas-view';
import { ATLAS_VIEW_TYPE, isAtlasView } from '../atlasViewType';
import { levelObjects } from '../levels/levelObjects';
import { strokeWidth } from '../annotations/drawSizes';
import { markOfInk, TURNED_SIZE, type SketchStroke } from './sketchInks';

/** The Atlas view that has the scene at `scenePath` among its tabs, or null. */
export function viewOfScene(app: App, scenePath: string): AtlasView | null {
  for (const leaf of app.workspace.getLeavesOfType(ATLAS_VIEW_TYPE)) {
    const { view } = leaf;
    if (isAtlasView(view) && view.tabMetaStore.getState().getTabByFilePath(scenePath)) return view;
  }
  return null;
}

/** The view whose store holds the scene at `scenePath` loaded, or null where another scene (or none) is shown. */
export function viewShowing(app: App, scenePath: string): AtlasView | null {
  const view = viewOfScene(app, scenePath);
  const state = view?.getStore().getState();
  return view && state?.mapLoaded && state.mapPath === scenePath ? view : null;
}

/** A sketch line as its scene holds it: the drawing's id, and the line in squares of the sheet. */
export interface DrawnStroke extends SketchStroke {
  id: string;
}

/** The shapes a sketch line is drawn as: by hand, straight, a square (whose points are its corners and the first again) or a circle (points around it and the first again); what the eraser leaves of a shape is a free line. */
const SKETCH_SHAPES: ReadonlySet<string> = new Set(['pen', 'line', 'rectangle', 'ellipse', 'free']);

/** Whether a line is as thick as one that marks steps turned across their mark, and no paint by squares, which is thicker and see-through. */
const turned = (line: { width: number; opacity: number }, cell: number): boolean => line.opacity === 1 && line.width > (strokeWidth('m', cell) + strokeWidth(TURNED_SIZE, cell)) / 2;

/** The sketch a view's scene holds: every line and square in a sketch ink, in the order they were drawn, in squares. */
export function drawnStrokes(view: AtlasView): DrawnStroke[] {
  const state = view.getStore().getState();
  const size = state.grid?.size ?? 0;
  const cell = size > 0 ? size : 1;
  const drawn: (DrawnStroke & { at: number })[] = [];
  for (const annotation of annotationList(levelObjects(state))) {
    if (annotation.kind !== 'drawing' || !SKETCH_SHAPES.has(annotation.shape)) continue;
    const mark = markOfInk(annotation.color);
    if (!mark) continue;
    drawn.push({ id: annotation.id, ...mark, ...(annotation.opacity < 1 && { cells: true as const }), ...(annotation.dash !== null && { flip: true as const }), ...(turned(annotation, cell) && { turn: true as const }), points: annotation.points.map((p) => ({ x: p.x / cell, y: p.y / cell })), at: annotation.record.timestamp });
  }
  return drawn.sort((a, b) => a.at - b.at).map(({ at: _at, ...stroke }) => stroke);
}
