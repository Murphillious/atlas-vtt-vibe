// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { App } from 'obsidian';
import type { DrawingInput } from '../../../src/app/annotations/annotationTypes';
import { ellipsePoints } from '../../../src/app/annotations/shapeOutlines';
import type { AtlasView } from '../../../src/app/atlas-view';
import { ATLAS_VIEW_TYPE } from '../../../src/app/atlasViewType';
import { eraseSketchAt } from '../../../src/app/battlemapSketch/sketchErase';
import { SKETCH_INKS } from '../../../src/app/battlemapSketch/sketchInks';
import { grabSketchAt } from '../../../src/app/battlemapSketch/sketchMove';
import { setSketchEraseWhole, setSketchPen, setSketchTool } from '../../../src/app/battlemapSketch/sketchSession';
import { sketchStateOf, type RunningSketch } from '../../../src/app/battlemapSketch/sketchState';
import { drawnStrokes } from '../../../src/app/battlemapSketch/sketchView';
import { createViewAtlasStore, type ViewAtlasStore } from '../../../src/app/storeFactory';
import { getHistoryStore } from '../../../src/app/stores/history';
import { toolSwitch } from '../../../src/app/types/toolSwitches';
import { createInMemoryApp } from '../../mocks/inMemoryVault';

const SCENE = 'atlas-vtt/collections/Tests/Sketch.atlasmap';
const CELL = 70;

/** A sketch under way on a loaded sheet, as the session, the eraser and Move find it. */
function sketching(): { app: App; store: ViewAtlasStore; view: AtlasView; steps(): number } {
  const { app } = createInMemoryApp();
  const store = createViewAtlasStore(app, `sketch-lines-${Math.random()}`);
  const state = store.getState();
  store.setState({ persistenceEnabled: false, mapLoaded: true, mapPath: SCENE, grid: { ...state.grid, size: CELL, snapToGrid: false } });
  const view = { getViewType: () => ATLAS_VIEW_TYPE, atlasStore: store, getStore: () => store, tabMetaStore: { getState: () => ({ getTabByFilePath: (path: string) => (path === SCENE ? { id: 'tab' } : undefined) }) } } as unknown as AtlasView;
  app.workspace.getLeavesOfType = (() => [{ view }]) as unknown as App['workspace']['getLeavesOfType'];
  const sketch: RunningSketch = { scenePath: SCENE, sheetPath: 'sheet.webp', kind: 'cavern', look: 'print', display: '55', grid: 1, pen: 'wall', brush: 'foliage', tool: 'free', eraseWhole: true, descend: false, turn: false, busy: false, preview: null, before: null };
  sketchStateOf(app).set(sketch);
  const history = getHistoryStore(store);
  if (!history) throw new Error('the store has no history');
  history.getState().clear();
  return { app, store, view, steps: () => history.getState().pastStates.length };
}

const wall = (points: { x: number; y: number }[], type: 'pen' | 'circle' = 'pen'): DrawingInput => ({ type, points, color: SKETCH_INKS.wall, width: 6, opacity: 1, playerVisible: true });

describe('a battlemap sketch\'s lines', () => {
  it('reads a circle as a line of the sketch: its outline, closed', () => {
    const { store, view } = sketching();
    store.getState().addDrawing(wall(ellipsePoints({ x: 70, y: 70 }, { x: 350, y: 350 }), 'circle'));
    const [circle] = drawnStrokes(view);
    expect(circle?.pen).toBe('wall');
    expect(circle?.points[0]).toEqual(circle?.points[circle.points.length - 1]);
    const xs = circle?.points.map((point) => point.x) ?? [];
    expect(Math.min(...xs)).toBeCloseTo(1, 6);
    expect(Math.max(...xs)).toBeCloseTo(5, 6);
  });

  it('draws the circle tool as the Draw tool\'s ellipse held to even sides, and Move as its Select mode', () => {
    const { app, store } = sketching();
    setSketchTool(app, 'circle');
    expect(store.getState().drawTool.mode).toBe('ellipse');
    expect(toolSwitch(store.getState(), 'drawConstrain')).toBe(true);
    setSketchTool(app, 'move');
    expect(store.getState().drawTool.mode).toBe('select');
    expect(toolSwitch(store.getState(), 'drawConstrain')).toBe(false);
    expect(store.getState().activeTool).toBe('draw');
    // A pen taken up puts Move down
    setSketchPen(app, 'rock');
    expect(sketchStateOf(app).get()?.tool).toBe('free');
    expect(store.getState().drawTool.mode).toBe('pen');
  });

  it('moves the line a press on the glass takes hold of, as one undo step, and puts back one whose pointer is lost', () => {
    const { app, store, view, steps } = sketching();
    store.getState().addDrawing(wall([{ x: 100, y: 100 }, { x: 300, y: 100 }]));
    const before = steps();
    expect(grabSketchAt(app, { x: 200, y: 400 }, 14)).toBeNull();
    const grab = grabSketchAt(app, { x: 200, y: 104 }, 14);
    grab?.to({ x: 230, y: 150 });
    grab?.to({ x: 260, y: 204 });
    grab?.end(true);
    expect(drawnStrokes(view)[0]?.points.map((point) => [point.x * CELL, point.y * CELL])).toEqual([[160, 200], [360, 200]]);
    expect(steps()).toBe(before + 1);
    const lost = grabSketchAt(app, { x: 200, y: 200 }, 14);
    lost?.to({ x: 500, y: 500 });
    lost?.end(false);
    expect(drawnStrokes(view)[0]?.points.map((point) => [point.x * CELL, point.y * CELL])).toEqual([[160, 200], [360, 200]]);
    expect(steps()).toBe(before + 1);
  });

  it('erases the whole line touched, or with the switch off only what the brush passes over', () => {
    const { app, store, view } = sketching();
    store.getState().addDrawing(wall([{ x: 100, y: 100 }, { x: 500, y: 100 }]));
    setSketchEraseWhole(app, false);
    expect(store.getState().drawTool.eraseWhole).toBe(false);
    eraseSketchAt(app, { x: 300, y: 100 }, 20);
    const left = drawnStrokes(view);
    expect(left).toHaveLength(2);
    const ends = left.flatMap((line) => line.points.map((point) => point.x * CELL)).sort((a, b) => a - b);
    expect(ends[0]).toBeCloseTo(100, 6);
    expect(ends[ends.length - 1]).toBeCloseTo(500, 6);
    // Nothing of the line is left inside the brush
    expect(ends.some((x) => x > 281 && x < 319)).toBe(false);
    setSketchEraseWhole(app, true);
    eraseSketchAt(app, { x: 150, y: 100 }, 20);
    expect(drawnStrokes(view)).toHaveLength(1);
  });
});
