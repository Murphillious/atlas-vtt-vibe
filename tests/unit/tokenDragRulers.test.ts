// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { GridSystem } from '../../src/app/grid/GridSystem';
import type { MeasurementSettings } from '../../src/app/grid/measurementFormat';
import { DragRuler } from '../../src/app/pixi/token-renderer/DragRuler';
import type { DragRulerView } from '../../src/app/pixi/token-renderer/DragRulerView';
import { TokenDragRulers } from '../../src/app/pixi/token-renderer/TokenDragRulers';
import { setWindowDrags } from '../../src/app/playerMoves/heldOnWindow';
import { createViewAtlasStore } from '../../src/app/storeFactory';
import type { TokenEntity } from '../../src/app/types';
import { createInMemoryApp } from '../mocks/inMemoryVault';

const CELL = 70;
const center = (col: number, row: number): { x: number; y: number } => ({ x: CELL / 2 + col * CELL, y: CELL / 2 + row * CELL });
const token = (id: string, col: number): TokenEntity => ({ id, kind: 'token', imagePath: `${id}.png`, size: 1, ...center(col, 0) });

interface FakeView {
  table: boolean;
  draw: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
  layers: { visible: boolean }[];
}

/** A map whose rulers follow the drags of a player window, with the GM's drag distances switched off. */
function map(): { rulers: TokenDragRulers; views: FakeView[]; prepared: string[]; ways: Map<string, { x: number; y: number }[]>; move(id: string, col: number): void } {
  const store = createViewAtlasStore(createInMemoryApp().app, `token-drag-rulers-${Math.random()}`);
  const state = store.getState();
  store.setState({ persistenceEnabled: false, mapLoaded: true, objects: { ...state.objects, tokens: { ogre: token('ogre', 0), bear: token('bear', 5) } } });
  const views: FakeView[] = [];
  const gridSystem = {
    getOptions: () => ({ type: 'square', size: CELL, offsetX: 0, offsetY: 0 }),
    snapTokenCenter: (x: number, y: number) => center(Math.floor(x / CELL), Math.floor(y / CELL)),
  };
  const settings = { mode: 'metric', unitType: 'feet', unitDistance: 5, diagonalRule: 'equidistant', rangeBands: [] } as unknown as MeasurementSettings;
  const ways = new Map<string, { x: number; y: number }[]>();
  const prepared: string[] = [];
  setWindowDrags(store, { draggerOf: (id) => (ways.has(id) ? 'finger' : undefined), ways: () => ways });
  const rulers = new TokenDragRulers((table) => {
    const view: FakeView = { table, draw: vi.fn(), destroy: vi.fn(), layers: [{ visible: true }] };
    views.push(view);
    // As the map makes them: the GM's own ruler goes by the setting (off here), the window's is always drawn
    return new DragRuler({ ...view, clear: vi.fn(), dissolve: vi.fn(), standFor: () => () => undefined } as unknown as DragRulerView, gridSystem as unknown as GridSystem, store, () => settings, () => true, () => table, null, !table);
  }, store, (taken) => prepared.push(taken.id));
  return { rulers, views, prepared, ways, move: (id, col) => store.getState().moveToken(id, center(col, 0).x, center(col, 0).y) };
}

const distance = (view: FakeView | undefined): unknown => view?.draw.mock.lastCall?.[1];

describe('the drag rulers of a map', () => {
  it('measure a token dragged on the player window as its drag moves it, with drag distances switched off', () => {
    const { views, ways, move } = map();
    ways.set('ogre', [center(0, 0)]);
    move('ogre', 3);
    const ruler = views.find((view) => view.table);
    expect(distance(ruler)).toBe('15ft');
    move('ogre', 4);
    expect(distance(ruler)).toBe('20ft');
    expect(views.filter((view) => view.table)).toHaveLength(1);
  });

  it('measure every token fingers drag at once, each with a ruler of its own', () => {
    const { views, ways, move } = map();
    ways.set('ogre', [center(0, 0)]);
    ways.set('bear', [center(5, 0)]);
    move('ogre', 2);
    move('bear', 9);
    expect(views.filter((view) => view.table).map(distance)).toEqual(['10ft', '20ft']);
  });

  it('have the speed of a token read once a drag on the window takes it, as the GM\'s own drag does', () => {
    const { prepared, ways, move } = map();
    ways.set('ogre', [center(0, 0)]);
    move('ogre', 1);
    move('ogre', 2);
    expect(prepared).toEqual(['ogre']);
  });

  it('take the ruler away when the drag is over, also where it ends after its last write', async () => {
    const { views, ways, move } = map();
    ways.set('ogre', [center(0, 0)]);
    move('ogre', 3);
    const ruler = views.find((view) => view.table);
    // The drop writes the token's place and only then lets go of it
    move('ogre', 4);
    ways.clear();
    expect(ruler?.destroy).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(ruler?.destroy).toHaveBeenCalledTimes(1);
  });

  it('follow nothing once the map is gone', () => {
    const { rulers, views, ways, move } = map();
    rulers.destroy();
    ways.set('ogre', [center(0, 0)]);
    move('ogre', 3);
    expect(views.filter((view) => view.table)).toHaveLength(0);
  });
});
