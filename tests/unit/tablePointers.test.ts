// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayerFrameSource } from '../../src/app/services/PlayerFrameMirror';
import { isTableStore } from '../../src/app/services/tableStore';
import { TablePointers } from '../../src/app/services/TablePointers';
import { createViewAtlasStore, type ViewAtlasStore } from '../../src/app/storeFactory';
import { getHistoryStore } from '../../src/app/stores/history';
import type { TokenEntity } from '../../src/app/types';
import { createInMemoryApp } from '../mocks/inMemoryVault';
import { frameSource } from '../mocks/playerFrameSource';

const token = (id: string, x: number, y: number): TokenEntity => ({ id, kind: 'token', imagePath: `${id}.png`, x, y });

interface Table {
  readonly store: ViewAtlasStore;
  readonly pointers: TablePointers;
  enabled: boolean;
  drawing: boolean;
  sketching: boolean;
  shape: 'pen' | 'line' | 'rectangle' | 'ellipse';
  /** What Move takes hold of: the grabs it handed out, or null while it is not in hand. */
  grabs: { from: { x: number; y: number }; to: { x: number; y: number }[]; ended: boolean | null }[] | null;
  /** Whether a line lies under the pointer for Move to take. */
  lineUnder: boolean;
  erased: { x: number; y: number; reach: number }[] | null;
  source: PlayerFrameSource | null;
  place(id: string): [number, number];
  drawings(): number;
  steps(): number;
}

function table(): Table {
  const store = createViewAtlasStore(createInMemoryApp().app, `table-pointers-${Math.random()}`);
  const state = store.getState();
  store.setState({ persistenceEnabled: false, mapLoaded: true, grid: { ...state.grid, snapToGrid: false }, objects: { ...state.objects, tokens: { ogre: token('ogre', 100, 100), bear: token('bear', 600, 100) } } });
  const history = getHistoryStore(store);
  if (history === null) throw new Error('the store has no history');
  history.getState().clear();
  const tableStore: unknown = store;
  if (!isTableStore(tableStore)) throw new Error('the view store takes no recipe');
  const source = frameSource({
    tableStore,
    getMapSize: () => ({ width: 2000, height: 2000 }),
    // Players are shown one pin, at the ogre's place and another at (1500, 1500): a fingertip's reach around each
    playerPinAt: (x, y, reach) => [{ id: 'under-ogre', name: 'Cellar', x: 100, y: 100 }, { id: 'inn', name: 'The Cutlass', x: 1500, y: 1500 }].find((one) => Math.hypot(x - one.x, y - one.y) <= reach) ?? null,
  });
  const made: Table = {
    store,
    pointers: null as never,
    enabled: true,
    drawing: false,
    sketching: false,
    shape: 'pen',
    erased: null,
    grabs: null,
    lineUnder: true,
    source,
    place: (id) => {
      const at = store.getState().objects.tokens[id];
      return [at?.x ?? Number.NaN, at?.y ?? Number.NaN];
    },
    drawings: () => Object.keys(store.getState().objects.drawings).length,
    steps: () => history.getState().pastStates.length,
  };
  const pointers = new TablePointers({
    enabled: () => made.enabled,
    // The window's mover takes both tokens, each within 35 pixels of its centre
    takesToken: (at) => Object.values(store.getState().objects.tokens).some((one) => Math.hypot(at.x - one.x, at.y - one.y) <= 35),
    source: () => made.source,
    drawing: () => made.drawing || made.sketching,
    drawsOnly: () => made.sketching,
    shape: () => made.shape,
    eraser: () => (made.erased === null ? null : (at, reach) => void made.erased?.push({ ...at, reach })),
    mover: () => (made.grabs === null ? null : (at) => {
      if (!made.lineUnder) return null;
      const grab: NonNullable<Table['grabs']>[number] = { from: at, to: [], ended: null };
      made.grabs?.push(grab);
      return { to: (now) => void grab.to.push(now), end: (kept) => { grab.ended = kept; } };
    }),
    look: () => ({ colour: '#086ddd', size: 'm' }),
  });
  return Object.assign(made, { pointers });
}

describe('pointers on the players\' picture', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('leave the token they came down on to the window\'s mover, and draw on the bare map only while the pencil is on', () => {
    const t = table();
    t.drawing = true;
    expect(t.pointers.down(1, { x: 100, y: 100 }, 1)).toBe(false);
    t.pointers.move(1, [{ x: 200, y: 150 }, { x: 400, y: 300 }]);
    expect(t.pointers.up(1, { x: 400, y: 300 })).toBeNull();
    expect(t.place('ogre')).toEqual([100, 100]);
    expect(t.drawings()).toBe(0);
    t.drawing = false;

    expect(t.pointers.down(2, { x: 1000, y: 1000 }, 1)).toBe(false);
    t.drawing = true;
    expect(t.pointers.down(2, { x: 1000, y: 1000 }, 1)).toBe(true);
    t.pointers.move(2, [{ x: 1100, y: 1050 }]);
    t.pointers.up(2, { x: 1100, y: 1050 });
    expect(t.drawings()).toBe(1);
    expect(t.steps()).toBe(1);
  });

  it('draw wherever they come down while a battlemap is sketched: a token stays and a pin is not tapped', () => {
    const t = table();
    t.sketching = true;
    expect(t.pointers.down(1, { x: 100, y: 100 }, 1)).toBe(true);
    t.pointers.move(1, [{ x: 200, y: 150 }, { x: 400, y: 300 }]);
    expect(t.pointers.up(1, { x: 400, y: 300 })).toBeNull();
    expect(t.place('ogre')).toEqual([100, 100]);
    expect(t.drawings()).toBe(1);
    expect(t.pointers.down(2, { x: 1500, y: 1500 }, 1)).toBe(true);
    expect(t.pointers.up(2, { x: 1500, y: 1500 })).toBeNull();
  });

  it('draw a square from where they came down to where they let go, and a straight line likewise', () => {
    const t = table();
    t.sketching = true;
    t.shape = 'rectangle';
    t.pointers.down(1, { x: 300, y: 300 }, 1);
    t.pointers.move(1, [{ x: 500, y: 350 }, { x: 900, y: 700 }]);
    t.pointers.up(1, { x: 900, y: 700 });
    t.shape = 'line';
    t.pointers.down(2, { x: 300, y: 1200 }, 1);
    t.pointers.move(2, [{ x: 500, y: 1500 }, { x: 900, y: 1300 }]);
    t.pointers.up(2, { x: 900, y: 1300 });
    const drawn = Object.values(t.store.getState().objects.drawings);
    const xs = (points: readonly { x: number; y: number }[]): number[] => [...new Set(points.map((point) => point.x))].sort((a, b) => a - b);
    expect(drawn.map((drawing) => drawing.type)).toEqual(['rectangle', 'line']);
    expect(xs(drawn[0]?.points ?? [])).toEqual([300, 900]);
    expect(drawn[1]?.points).toEqual([{ x: 300, y: 1200 }, { x: 900, y: 1300 }]);
  });

  it('draw a circle in the square dragged, whatever the drag\'s shape', () => {
    const t = table();
    t.sketching = true;
    t.shape = 'ellipse';
    t.pointers.down(1, { x: 300, y: 300 }, 1);
    t.pointers.move(1, [{ x: 500, y: 350 }, { x: 700, y: 400 }]);
    t.pointers.up(1, { x: 700, y: 400 });
    const [circle] = Object.values(t.store.getState().objects.drawings);
    const xs = (circle?.points ?? []).map((point) => point.x);
    const ys = (circle?.points ?? []).map((point) => point.y);
    expect(circle?.type).toBe('circle');
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(400, 6);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(400, 6);
    expect(Math.min(...ys)).toBeCloseTo(300, 6);
  });

  it('drag the line they came down on while Move is in hand, and draw nothing', () => {
    const t = table();
    t.sketching = true;
    t.grabs = [];
    expect(t.pointers.down(1, { x: 300, y: 300 }, 1)).toBe(true);
    t.pointers.move(1, [{ x: 340, y: 310 }, { x: 400, y: 360 }]);
    t.pointers.up(1, { x: 400, y: 360 });
    expect(t.grabs).toEqual([{ from: { x: 300, y: 300 }, to: [{ x: 400, y: 360 }], ended: true }]);
    // A pointer that is lost puts the line back
    t.pointers.down(2, { x: 300, y: 300 }, 1);
    t.pointers.move(2, [{ x: 400, y: 360 }]);
    t.pointers.up(2, null);
    expect(t.grabs[1]?.ended).toBe(false);
    // Beside every line Move takes nothing, and no line is drawn
    t.lineUnder = false;
    expect(t.pointers.down(3, { x: 900, y: 900 }, 1)).toBe(false);
    expect(t.drawings()).toBe(0);
  });

  it('erase where they go while the eraser is in hand, and draw nothing', () => {
    const t = table();
    t.sketching = true;
    t.erased = [];
    expect(t.pointers.down(1, { x: 300, y: 300 }, 2)).toBe(true);
    t.pointers.move(1, [{ x: 320, y: 300 }, { x: 340, y: 300 }]);
    t.pointers.up(1, { x: 340, y: 300 });
    expect(t.erased.map((place) => place.x)).toEqual([300, 320, 340]);
    expect(t.erased[0]?.reach).toBe(28);
    expect(t.drawings()).toBe(0);
  });

  it('name the pin a finger tapped, and nothing where it slid away, was lost, or a token stood over the pin', () => {
    const t = table();
    t.drawing = true;
    expect(t.pointers.down(1, { x: 1510, y: 1495 }, 1)).toBe(true);
    expect(t.pointers.up(1, { x: 1510, y: 1495 })).toMatchObject({ id: 'inn', name: 'The Cutlass' });
    // A tap on a pin draws no line and leaves no undo step
    expect(t.drawings()).toBe(0);
    expect(t.steps()).toBe(0);

    t.pointers.down(2, { x: 1500, y: 1500 }, 1);
    t.pointers.move(2, [{ x: 1700, y: 1700 }]);
    expect(t.pointers.up(2, { x: 1700, y: 1700 })).toBeNull();
    expect(t.drawings()).toBe(0);

    t.pointers.down(3, { x: 1500, y: 1500 }, 1);
    expect(t.pointers.up(3, null)).toBeNull();

    // The token over a pin takes the finger, as it does anywhere
    expect(t.pointers.down(4, { x: 100, y: 100 }, 1)).toBe(false);
    expect(t.pointers.up(4, { x: 100, y: 100 })).toBeNull();
  });

  it('act together: two fingers draw two lines while a third taps a pin', () => {
    const t = table();
    t.drawing = true;
    t.pointers.down(1, { x: 300, y: 400 }, 1);
    t.pointers.down(2, { x: 1000, y: 1000 }, 1);
    t.pointers.down(3, { x: 1500, y: 1500 }, 1);
    t.pointers.move(1, [{ x: 300, y: 700 }]);
    t.pointers.move(2, [{ x: 1200, y: 1200 }]);
    expect(t.pointers.up(3, { x: 1500, y: 1500 })).toMatchObject({ id: 'inn' });
    t.pointers.up(1, { x: 300, y: 700 });
    t.pointers.up(2, { x: 1200, y: 1200 });
    expect(t.drawings()).toBe(2);
  });

  it('take a tap for a tap, by the glass it was made on, however far that is on the map', () => {
    const t = table();
    // Zoomed far out: one pixel of glass is 20 of the map, so 40 map pixels are two of the glass
    t.pointers.down(1, { x: 1500, y: 1500 }, 20);
    t.pointers.move(1, [{ x: 1540, y: 1500 }]);
    expect(t.pointers.up(1, { x: 1540, y: 1500 })).toMatchObject({ id: 'inn' });
    // Zoomed in: the same 40 map pixels are a drag
    t.pointers.down(1, { x: 1500, y: 1500 }, 0.5);
    t.pointers.move(1, [{ x: 1540, y: 1500 }]);
    expect(t.pointers.up(1, { x: 1540, y: 1500 })).toBeNull();
    expect(t.steps()).toBe(0);
  });

  it('leave no line when they are lost, all of them or only some', () => {
    const t = table();
    t.drawing = true;
    t.pointers.down(1, { x: 300, y: 400 }, 1);
    t.pointers.down(1_000_001, { x: 600, y: 400 }, 1);
    t.pointers.down(1_000_002, { x: 1000, y: 1000 }, 1);
    t.pointers.move(1, [{ x: 300, y: 700 }]);
    t.pointers.move(1_000_001, [{ x: 600, y: 700 }]);
    t.pointers.move(1_000_002, [{ x: 1200, y: 1200 }]);
    // A stream ended: its fingers are lost, the window's own goes on
    t.pointers.cancelAll((pointer) => pointer >= 1_000_000);
    expect(t.pointers.holds(1_000_001)).toBe(false);
    expect(t.pointers.holds(1)).toBe(true);
    t.pointers.up(1, null);
    expect(t.drawings()).toBe(0);
    expect(t.steps()).toBe(0);
  });

  it('follow the setting and the pencil: off, what they held is let go', () => {
    const t = table();
    t.drawing = true;
    t.pointers.down(1, { x: 1500, y: 1500 }, 1);
    t.pointers.down(2, { x: 1000, y: 1000 }, 1);
    t.pointers.move(2, [{ x: 1200, y: 1200 }]);
    t.drawing = false;
    t.pointers.refresh();
    expect(t.pointers.holds(2)).toBe(false);
    expect(t.pointers.holds(1)).toBe(true);
    t.enabled = false;
    t.pointers.refresh();
    expect(t.pointers.holds(1)).toBe(false);
    expect(t.pointers.down(3, { x: 1500, y: 1500 }, 1)).toBe(false);
    expect(t.drawings()).toBe(0);
  });

  it('take nothing while players are shown no scene', () => {
    const t = table();
    t.source = null;
    expect(t.pointers.down(1, { x: 100, y: 100 }, 1)).toBe(false);
  });
});
