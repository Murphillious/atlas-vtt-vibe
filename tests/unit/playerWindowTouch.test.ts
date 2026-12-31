// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayerFrameSource } from '../../src/app/services/PlayerFrameMirror';
import { isTableStore } from '../../src/app/services/tableStore';
import { PLAYER_WINDOW_IDLE_CLASS, PLAYER_WINDOW_TOUCH_CLASS, PlayerWindowTouch } from '../../src/app/services/PlayerWindowTouch';
import { createViewAtlasStore, type ViewAtlasStore } from '../../src/app/storeFactory';
import { getHistoryStore } from '../../src/app/stores/history';
import type { PlayerFrame } from '../../src/app/types/playerFrame';
import type { TokenEntity } from '../../src/app/types';
import { installPointerEvents, pointerEvent, type PointerInit } from '../helpers/pointerEvents';
import { createInMemoryApp } from '../mocks/inMemoryVault';
import { frameSource, FRAME } from '../mocks/playerFrameSource';

/** The window is the frame's size, so a point `(dx, dy)` from its middle is that place on the map. */
const WINDOW = { width: FRAME.width, height: FRAME.height };
const MIDDLE = { x: WINDOW.width / 2, y: WINDOW.height / 2 };
const OGRE = { x: 100, y: 100 };

interface Glass {
  readonly store: ViewAtlasStore;
  readonly canvas: HTMLCanvasElement;
  readonly overlays: HTMLElement;
  readonly touch: PlayerWindowTouch;
  readonly tokenAt: ReturnType<typeof vi.fn<(at: { x: number; y: number }) => boolean>>;
  lines(): { readonly points: readonly { x: number; y: number }[] }[];
  enabled: boolean;
  /** Whether the window's pencil is on. */
  drawing: boolean;
  frame: PlayerFrame | null;
  turn: number;
  place(): [number, number];
  steps(): number;
}

/** A pointer event at a place of the map, as the unturned window shows it. */
function at(type: string, world: { x: number; y: number }, init: PointerInit = {}): PointerEvent {
  return pointerEvent(type, { clientX: MIDDLE.x + world.x, clientY: MIDDLE.y + world.y, button: 0, ...init });
}

function glass(): Glass {
  const store = createViewAtlasStore(createInMemoryApp().app, `table-touch-${Math.random()}`);
  const ogre: TokenEntity = { id: 'ogre', kind: 'token', imagePath: 'ogre.png', ...OGRE };
  const state = store.getState();
  store.setState({ persistenceEnabled: false, mapLoaded: true, grid: { ...state.grid, snapToGrid: false }, objects: { ...state.objects, tokens: { ogre } } });
  const history = getHistoryStore(store);
  if (history === null) throw new Error('the store has no history');
  history.getState().clear();
  const tableStore: unknown = store;
  if (!isTableStore(tableStore)) throw new Error('the view store takes no recipe');

  const canvas = document.body.createEl('canvas');
  const overlays = document.body.createDiv();
  vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: WINDOW.width, bottom: WINDOW.height, x: 0, y: 0, ...WINDOW, toJSON: () => ({}) });
  vi.spyOn(canvas, 'clientWidth', 'get').mockReturnValue(WINDOW.width);
  vi.spyOn(canvas, 'clientHeight', 'get').mockReturnValue(WINDOW.height);

  // The window's mover takes the ogre, within 35 pixels of its centre
  const tokenAt = vi.fn(({ x, y }: { x: number; y: number }): boolean => {
    const token = store.getState().objects.tokens.ogre;
    return token !== undefined && Math.hypot(x - token.x, y - token.y) <= 35;
  });
  const source: PlayerFrameSource = frameSource({ tableStore, getMapSize: () => ({ width: 2000, height: 2000 }) });
  const table: Glass = {
    store, canvas, overlays, tokenAt,
    enabled: true,
    drawing: true,
    lines: () => Object.values(store.getState().objects.drawings),
    frame: FRAME,
    turn: 0,
    touch: null as never,
    place: () => {
      const token = store.getState().objects.tokens.ogre;
      return [token?.x ?? Number.NaN, token?.y ?? Number.NaN];
    },
    steps: () => history.getState().pastStates.length,
  };
  const touch = new PlayerWindowTouch(canvas, overlays, {
    enabled: () => table.enabled,
    takesToken: tokenAt,
    source: () => source,
    frame: () => table.frame,
    turnDegrees: () => table.turn,
    drawing: () => table.drawing,
    look: () => ({ colour: '#e93147', size: 'm' }),
  });
  return Object.assign(table, { touch });
}

/** Presses the map at `from`, drags to each of `to` and lets go at the last. */
function drag(g: Glass, from: { x: number; y: number }, to: readonly { x: number; y: number }[], init: PointerInit = {}, target: HTMLElement = g.canvas): void {
  target.dispatchEvent(at('pointerdown', from, init));
  for (const place of to) document.dispatchEvent(at('pointermove', place, init));
  document.dispatchEvent(at('pointerup', to[to.length - 1] ?? from, init));
}

let made: Glass[] = [];
const make = (): Glass => {
  const g = glass();
  made.push(g);
  return g;
};

beforeEach(() => {
  installPointerEvents();
  vi.useFakeTimers();
});
afterEach(() => {
  for (const g of made) g.touch.destroy();
  made = [];
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.empty();
  document.body.className = '';
});

const BARE = { x: 500, y: 500 };
const FAR = { x: 640, y: 600 };

describe('presses on the player window\'s map', () => {
  it('draw a line on the bare map while the pencil is on, as one undo step, by mouse, finger and pen', () => {
    for (const pointerType of ['mouse', 'touch', 'pen'] as const) {
      const g = make();
      drag(g, BARE, [{ x: 560, y: 520 }, FAR], { pointerType, pointerId: 7 });
      const drawings = Object.values(g.store.getState().objects.drawings);
      expect(drawings).toHaveLength(1);
      expect(drawings[0]).toMatchObject({ type: 'pen', color: '#e93147', by: 'table' });
      expect(drawings[0]?.hidden).toBeUndefined();
      expect(drawings[0]?.points.at(-1)).toEqual(FAR);
      expect(g.steps()).toBe(1);
    }
  });

  it('leave a press on a token to the window\'s mover: it draws nothing and moves nothing here', () => {
    const g = make();
    drag(g, OGRE, [{ x: 300, y: 100 }], { pointerId: 4 });
    expect(g.tokenAt).toHaveBeenCalled();
    expect(g.place()).toEqual([OGRE.x, OGRE.y]);
    expect(g.lines()).toHaveLength(0);
    expect(g.steps()).toBe(0);
  });

  it('take a press on the bare layer over the map as one on the map', () => {
    const g = make();
    drag(g, BARE, [FAR], {}, g.overlays);
    expect(g.lines()).toHaveLength(1);
  });

  it('leave a press on a widget, a list or a roll to it', () => {
    const g = make();
    const widget = g.overlays.createDiv();
    drag(g, BARE, [FAR], {}, widget);
    expect(g.tokenAt).not.toHaveBeenCalled();
    expect(g.lines()).toHaveLength(0);
  });

  it('take only the primary button of a mouse', () => {
    const g = make();
    drag(g, BARE, [FAR], { button: 2 });
    expect(g.lines()).toHaveLength(0);
  });

  it('do nothing while the setting is off, and the window keeps moving by its map', () => {
    const g = make();
    g.enabled = false;
    g.touch.refresh();
    expect(document.body.classList.contains(PLAYER_WINDOW_TOUCH_CLASS)).toBe(false);
    drag(g, BARE, [FAR]);
    expect(g.lines()).toHaveLength(0);

    g.enabled = true;
    g.touch.refresh();
    expect(document.body.classList.contains(PLAYER_WINDOW_TOUCH_CLASS)).toBe(true);
    drag(g, BARE, [FAR]);
    expect(g.lines()).toHaveLength(1);
  });

  it('drop the line when the setting is switched off mid-line', () => {
    const g = make();
    g.canvas.dispatchEvent(at('pointerdown', BARE));
    document.dispatchEvent(at('pointermove', { x: 600, y: 600 }));
    g.enabled = false;
    g.touch.refresh();
    document.dispatchEvent(at('pointermove', { x: 700, y: 700 }));
    document.dispatchEvent(at('pointerup', { x: 700, y: 700 }));
    expect(g.lines()).toHaveLength(0);
    expect(g.steps()).toBe(0);
  });

  it('draw nothing while players see a held picture, and drop a line under way when it comes', () => {
    const g = make();
    g.frame = null;
    drag(g, BARE, [FAR]);
    expect(g.lines()).toHaveLength(0);

    g.frame = FRAME;
    g.canvas.dispatchEvent(at('pointerdown', BARE));
    document.dispatchEvent(at('pointermove', { x: 600, y: 600 }));
    g.frame = null;
    document.dispatchEvent(at('pointerup', { x: 620, y: 600 }));
    expect(g.lines()).toHaveLength(0);
    expect(g.steps()).toBe(0);
  });

  it('drop the line when the pointer is lost', () => {
    const g = make();
    g.canvas.dispatchEvent(at('pointerdown', BARE, { pointerType: 'touch', pointerId: 3 }));
    document.dispatchEvent(at('pointermove', { x: 600, y: 600 }, { pointerType: 'touch', pointerId: 3 }));
    document.dispatchEvent(at('pointercancel', { x: 600, y: 600 }, { pointerType: 'touch', pointerId: 3 }));
    expect(g.lines()).toHaveLength(0);
  });

  it('follow the frame players see: paused on another place and zoom, the line lies under the finger', () => {
    const g = make();
    // Players are held on a view twice as close, centred on a place of the bare map
    g.frame = { ...FRAME, centerX: BARE.x, centerY: BARE.y, scale: 2 };
    // That place is in the window's middle; 200 pixels of glass are 100 of map
    drag(g, { x: 0, y: 0 }, [{ x: 200, y: 0 }]);
    expect(g.lines()[0]?.points.at(-1)).toEqual({ x: BARE.x + 100, y: BARE.y });
  });

  it('follow a table TV\'s turn', () => {
    const g = make();
    g.turn = 180;
    // Turned half round, a place shows opposite itself about the middle
    drag(g, { x: -BARE.x, y: -BARE.y }, [{ x: -FAR.x, y: -FAR.y }]);
    const end = g.lines()[0]?.points.at(-1);
    expect(end?.x).toBeCloseTo(FAR.x);
    expect(end?.y).toBeCloseTo(FAR.y);
  });

  it('hide a resting cursor, and show it again when it moves', () => {
    const g = make();
    window.dispatchEvent(at('pointermove', { x: 10, y: 10 }));
    expect(document.body.classList.contains(PLAYER_WINDOW_IDLE_CLASS)).toBe(false);
    vi.advanceTimersByTime(2_500);
    expect(document.body.classList.contains(PLAYER_WINDOW_IDLE_CLASS)).toBe(true);
    window.dispatchEvent(at('pointermove', { x: 20, y: 10 }));
    expect(document.body.classList.contains(PLAYER_WINDOW_IDLE_CLASS)).toBe(false);
    g.touch.destroy();
    vi.advanceTimersByTime(5_000);
    expect(document.body.classList.contains(PLAYER_WINDOW_IDLE_CLASS)).toBe(false);
  });

  it('hear nothing once destroyed', () => {
    const g = make();
    g.touch.destroy();
    expect(document.body.classList.contains(PLAYER_WINDOW_TOUCH_CLASS)).toBe(false);
    drag(g, BARE, [FAR]);
    expect(g.lines()).toHaveLength(0);
  });

  it('draw nothing while the pencil is off, for a tap, or once the pencil goes off mid-line', () => {
    const g = make();
    g.drawing = false;
    drag(g, BARE, [FAR]);
    g.drawing = true;
    drag(g, BARE, []);
    g.canvas.dispatchEvent(at('pointerdown', BARE));
    document.dispatchEvent(at('pointermove', { x: 600, y: 600 }));
    g.drawing = false;
    g.touch.refresh();
    document.dispatchEvent(at('pointerup', { x: 700, y: 700 }));
    expect(g.lines()).toHaveLength(0);
    expect(g.steps()).toBe(0);
  });

  it('drop the line under way when the window loses its focus', () => {
    const g = make();
    g.canvas.dispatchEvent(at('pointerdown', BARE));
    document.dispatchEvent(at('pointermove', { x: 600, y: 600 }));
    window.dispatchEvent(new Event('blur'));
    document.dispatchEvent(at('pointerup', { x: 700, y: 700 }));
    expect(g.lines()).toHaveLength(0);
  });
});
