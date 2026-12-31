// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { EventSystem } from 'pixi.js';
import { Viewport } from 'pixi-viewport';
import { circleOutline } from '../../src/app/lighting/roomCircle';
import { WallEditor } from '../../src/app/pixi/lighting/WallEditor';
import { jointsOf, shiftOntoWallEnd } from '../../src/app/pixi/lighting/wallMoves';
import { getHistoryStore } from '../../src/app/stores/history';
import { createViewAtlasStore, type ViewAtlasStore } from '../../src/app/storeFactory';
import type { Point } from '../../src/app/types/visionTypes';
import type { WallSegment } from '../../src/app/types/wallTypes';
import { EventEmitter } from '../../src/app/utils/typedEmitter';
import { createInMemoryApp } from '../mocks/inMemoryVault';
import { stubJsdomGraphics } from '../mocks/jsdomGraphics';

let cleanup: (() => void) | null = null;
afterEach(() => {
  cleanup?.();
  cleanup = null;
});

/** An editor over one wall from (100, 100) to (300, 100). */
function setup(): { editor: WallEditor; store: ViewAtlasStore; wall: string } {
  const restoreGraphics = stubJsdomGraphics();
  const events = { domElement: document.createElement('canvas') } as unknown as EventSystem;
  const viewport = new Viewport({ screenWidth: 800, screenHeight: 600, events });
  const { app } = createInMemoryApp({ files: {} });
  const store = createViewAtlasStore(app, `wall-move-${Math.random()}`);
  store.getState().setPersistenceEnabled(false);
  store.getState().setActiveTool('wall');
  const wall = store.getState().addObject('walls', { type: 'solid', p1: { x: 100, y: 100 }, p2: { x: 300, y: 100 }, closed: true });
  const editor = new WallEditor(viewport, store, new EventEmitter(), () => undefined, () => []);
  editor.layer.visible = true;
  cleanup = () => {
    editor.destroy();
    viewport.destroy();
    restoreGraphics();
  };
  return { editor, store, wall };
}

const steps = (store: ViewAtlasStore): number => getHistoryStore(store)?.getState().pastStates.length ?? 0;
const ends = (wall: WallSegment | undefined): [Point, Point] | null => (wall ? [wall.p1, wall.p2] : null);
const wallOf = (store: ViewAtlasStore, id: string): WallSegment | undefined => store.getState().objects.walls[id];

describe('moving walls as a whole', () => {
  it('moves a wall pressed on its line and dragged, as one undo step', () => {
    const { editor, store, wall } = setup();
    const before = steps(store);
    editor.pointerDown({ x: 200, y: 100 }, false, false);
    expect(editor.busy).toBe(true);
    editor.pointerMove({ x: 215, y: 130 });
    editor.pointerMove({ x: 230, y: 150 });
    editor.pointerUp();
    expect(ends(wallOf(store, wall))).toEqual([{ x: 130, y: 150 }, { x: 330, y: 150 }]);
    expect(steps(store)).toBe(before + 1);
    expect(editor.busy).toBe(false);
    store.temporal.getState().undo();
    expect(ends(wallOf(store, wall))).toEqual([{ x: 100, y: 100 }, { x: 300, y: 100 }]);
  });

  it('leaves a wall clicked in place where it is, without an undo step', () => {
    const { editor, store, wall } = setup();
    const before = steps(store);
    editor.pointerDown({ x: 200, y: 100 }, false, false);
    editor.pointerMove({ x: 201, y: 101 });
    editor.pointerUp();
    expect(ends(wallOf(store, wall))).toEqual([{ x: 100, y: 100 }, { x: 300, y: 100 }]);
    expect(steps(store)).toBe(before);
    expect(editor.walls.getSelectedWallIds()).toEqual([wall]);
  });

  it('puts the walls back when the press is lost, and leaves no undo step', () => {
    const { editor, store, wall } = setup();
    const before = steps(store);
    editor.pointerDown({ x: 200, y: 100 }, false, false);
    editor.pointerMove({ x: 260, y: 180 });
    editor.pointerCancel();
    expect(ends(wallOf(store, wall))).toEqual([{ x: 100, y: 100 }, { x: 300, y: 100 }]);
    expect(steps(store)).toBe(before);
    editor.pointerMove({ x: 400, y: 400 });
    expect(ends(wallOf(store, wall))).toEqual([{ x: 100, y: 100 }, { x: 300, y: 100 }]);
  });

  it('moves a round room whole: every wall of its ring by the same shift', () => {
    const { editor, store } = setup();
    const outline = circleOutline({ x: 400, y: 400 }, 100);
    const ring = store.getState().editWalls([], outline.map((p1, index) => ({ type: 'solid' as const, p1, p2: outline[(index + 1) % outline.length]!, closed: true, chainId: 'tower' })));
    const before = steps(store);
    const first = wallOf(store, ring[0]!)!;
    const grip = { x: (first.p1.x + first.p2.x) / 2, y: (first.p1.y + first.p2.y) / 2 };
    editor.pointerDown(grip, false, false);
    expect(editor.walls.getSelectedWallIds()).toHaveLength(ring.length);
    editor.pointerMove({ x: grip.x - 150, y: grip.y + 40 }, true);
    editor.pointerUp();
    ring.forEach((id, index) => {
      const next = outline[(index + 1) % outline.length]!;
      expect(wallOf(store, id)?.p1.x).toBeCloseTo(outline[index]!.x - 150, 6);
      expect(wallOf(store, id)?.p1.y).toBeCloseTo(outline[index]!.y + 40, 6);
      expect(wallOf(store, id)?.p2.x).toBeCloseTo(next.x - 150, 6);
      expect(wallOf(store, id)?.p2.y).toBeCloseTo(next.y + 40, 6);
    });
    expect(steps(store)).toBe(before + 1);
  });

  it('moves every selected chain, and leaves a wall that is not selected where it is', () => {
    const { editor, store, wall } = setup();
    const other = store.getState().addObject('walls', { type: 'solid', p1: { x: 100, y: 300 }, p2: { x: 300, y: 300 }, closed: true });
    const stays = store.getState().addObject('walls', { type: 'solid', p1: { x: 300, y: 100 }, p2: { x: 300, y: 200 }, closed: true });
    editor.pointerDown({ x: 200, y: 100 }, false, false);
    editor.pointerUp();
    editor.pointerDown({ x: 200, y: 300 }, false, true);
    editor.pointerMove({ x: 200, y: 350 }, true);
    editor.pointerUp();
    expect(ends(wallOf(store, wall))).toEqual([{ x: 100, y: 150 }, { x: 300, y: 150 }]);
    expect(ends(wallOf(store, other))).toEqual([{ x: 100, y: 350 }, { x: 300, y: 350 }]);
    expect(ends(wallOf(store, stays))).toEqual([{ x: 300, y: 100 }, { x: 300, y: 200 }]);
  });

  it('lands a moved wall\'s end on a wall end close by, and where the pointer is with Alt', () => {
    const { editor, store, wall } = setup();
    store.getState().addObject('walls', { type: 'solid', p1: { x: 500, y: 400 }, p2: { x: 500, y: 500 }, closed: true });
    editor.pointerDown({ x: 200, y: 100 }, false, false);
    // The wall's right end comes to (496, 397), within reach of the other wall's end at (500, 400)
    editor.pointerMove({ x: 396, y: 397 });
    expect(ends(wallOf(store, wall))).toEqual([{ x: 300, y: 400 }, { x: 500, y: 400 }]);
    editor.pointerMove({ x: 396, y: 397 }, true);
    expect(ends(wallOf(store, wall))).toEqual([{ x: 296, y: 397 }, { x: 496, y: 397 }]);
    editor.pointerUp();
  });

  it('moves the walls whole from a wall\'s end where the press says so, as the rooms mode\'s Move does', () => {
    const { editor, store, wall } = setup();
    editor.pointerDown({ x: 100, y: 100 }, false, false, false, true);
    editor.pointerMove({ x: 150, y: 140 }, true);
    editor.pointerUp();
    expect(ends(wallOf(store, wall))).toEqual([{ x: 150, y: 140 }, { x: 350, y: 140 }]);
  });

  it('opens a door clicked plainly instead of holding it', () => {
    const { editor, store } = setup();
    const door = store.getState().addObject('walls', { type: 'door', p1: { x: 100, y: 400 }, p2: { x: 170, y: 400 }, closed: true });
    editor.pointerDown({ x: 135, y: 400 }, false, false);
    expect(wallOf(store, door)?.closed).toBe(false);
    expect(editor.busy).toBe(false);
    editor.pointerMove({ x: 300, y: 500 });
    editor.pointerUp();
    expect(ends(wallOf(store, door))).toEqual([{ x: 100, y: 400 }, { x: 170, y: 400 }]);
  });

  it('holds nothing when a press takes the wall out of the selection', () => {
    const { editor, store, wall } = setup();
    editor.pointerDown({ x: 200, y: 100 }, false, false);
    editor.pointerUp();
    editor.pointerDown({ x: 200, y: 100 }, false, true);
    expect(editor.busy).toBe(false);
    editor.pointerMove({ x: 300, y: 300 });
    editor.pointerUp();
    expect(ends(wallOf(store, wall))).toEqual([{ x: 100, y: 100 }, { x: 300, y: 100 }]);
  });

  it('shows the move cursor over a selected wall', () => {
    const { editor } = setup();
    expect(editor.cursorAt({ x: 200, y: 100 })).toBe('pointer');
    editor.pointerDown({ x: 200, y: 100 }, false, false);
    editor.pointerUp();
    expect(editor.cursorAt({ x: 200, y: 100 })).toBe('move');
  });
});

describe('the shift of moved walls', () => {
  const places = [{ id: 'a', p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 } }, { id: 'b', p1: { x: 10, y: 0 }, p2: { x: 10, y: 10 } }];

  it('counts a joint walls share once', () => {
    expect(jointsOf(places)).toEqual([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }]);
  });

  it('lands on the nearest wall end within reach, and is itself where none is', () => {
    const joints = jointsOf(places);
    expect(shiftOntoWallEnd(joints, [{ x: 113, y: 2 }, { x: 60, y: 60 }], { x: 100, y: 0 }, 1)).toEqual({ x: 103, y: 2 });
    expect(shiftOntoWallEnd(joints, [{ x: 200, y: 200 }], { x: 100, y: 0 }, 1)).toEqual({ x: 100, y: 0 });
    expect(shiftOntoWallEnd(joints, [], { x: 100, y: 0 }, 1)).toEqual({ x: 100, y: 0 });
  });
});
