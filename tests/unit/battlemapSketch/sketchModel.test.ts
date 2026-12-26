import { describe, expect, it } from 'vitest';
import { SKETCH_SHEETS, SKETCH_SHEET_PX, SKETCH_SIZES, sketchCellPx, penOfInk, SKETCH_INKS, type SheetPoint, type SketchStroke } from '../../../src/app/battlemapSketch/sketchInks';
import { lineNear } from '../../../src/app/battlemapSketch/sketchErase';
import { sketchModel } from '../../../src/app/battlemapSketch/sketchModel';
import { sketchFloor } from '../../../src/app/battlemapSketch/sketchRaster';
import { mapLayout } from '../../../src/app/dungeons/render/layoutSize';
import { shapeDistance, type FloorShape } from '../../../src/app/dungeons/render/geometry';
import { visibleFloor } from '../../../src/app/dungeons/render/visibleDungeon';
import { dungeonWalls } from '../../../src/app/dungeons/scene/toWalls';
import { DEFAULT_VIEW } from '../../../src/app/dungeons/style';
import { dungeonStyle } from '../../../src/app/dungeons/styleCatalog';
import { emptyModel } from '../../fixtures/dungeonModelBuilder';

const SIZE = SKETCH_SHEETS.medium;
const INK = dungeonStyle('print');

/** A rectangle's outline as one closed line, wobbling a little as a hand does. */
function loop(x0: number, y0: number, x1: number, y1: number, gap = 0): SheetPoint[] {
  const corners = [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }, { x: x0, y: y0 + gap }];
  const points: SheetPoint[] = [];
  for (let i = 1; i < corners.length; i++) {
    const a = corners[i - 1]!;
    const b = corners[i]!;
    for (let step = 0; step <= 20; step++) points.push({ x: a.x + ((b.x - a.x) * step) / 20 + Math.sin(step) * 0.04, y: a.y + ((b.y - a.y) * step) / 20 + Math.cos(step) * 0.04 });
  }
  return points;
}

const wall = (points: SheetPoint[]): SketchStroke => ({ pen: 'wall', points });
const keys = (cells: readonly SheetPoint[]): string[] => cells.map((c) => `${c.x},${c.y}`).sort();
const inside = (shapes: readonly FloorShape[], x: number, y: number): boolean => Math.min(...shapes.map((s) => shapeDistance(s, x, y))) < 0;

describe('the floor a sketch encloses', () => {
  it('is the squares inside a closed wall line', () => {
    const floor = sketchFloor([wall(loop(4, 3, 12, 9))], SIZE);
    const expected: SheetPoint[] = [];
    for (let y = 3; y < 9; y++) for (let x = 4; x < 12; x++) expected.push({ x, y });
    expect(keys(floor.cells)).toEqual(keys(expected));
  });

  it('follows a line drawn between the grid lines to the nearer one', () => {
    const floor = sketchFloor([wall(loop(4.3, 3.3, 11.7, 8.7))], SIZE);
    expect(floor.isFloor(4, 3)).toBe(true);
    expect(floor.isFloor(11, 8)).toBe(true);
    expect(floor.isFloor(3, 3)).toBe(false);
    expect(floor.isFloor(12, 8)).toBe(false);
  });

  it('closes a gap of under half a square', () => {
    expect(sketchFloor([wall(loop(4, 3, 12, 9, 0.4))], SIZE).cells.length).toBe(48);
  });

  it('is nothing where the line stays open', () => {
    expect(sketchFloor([wall(loop(4, 3, 12, 9, 3))], SIZE).cells).toEqual([]);
    expect(sketchFloor([wall([{ x: 3, y: 3 }, { x: 14, y: 3.2 }])], SIZE).cells).toEqual([]);
  });

  it('never reaches the outermost squares of the sheet', () => {
    const floor = sketchFloor([wall(loop(0.2, 0.2, 31.8, 17.8))], SIZE);
    expect(floor.cells.length).toBe(30 * 16);
    expect(floor.isFloor(0, 5)).toBe(false);
  });

  it('turns a wall line inside the floor into rock, up to the outline', () => {
    const divider = wall([{ x: 8.5, y: 3 }, { x: 8.5, y: 9 }]);
    const floor = sketchFloor([wall(loop(4, 3, 12, 9)), divider], SIZE);
    for (let y = 3; y < 9; y++) expect(floor.isFloor(8, y)).toBe(false);
    expect(floor.isFloor(7, 5)).toBe(true);
    expect(floor.isFloor(9, 5)).toBe(true);
  });

  it('makes a hole of a large rock and a boulder of a small one', () => {
    const big: SketchStroke = { pen: 'rock', points: loop(6, 5, 8, 7) };
    const small: SketchStroke = { pen: 'rock', points: [{ x: 10.3, y: 4.4 }, { x: 10.6, y: 4.3 }, { x: 10.7, y: 4.7 }, { x: 10.4, y: 4.8 }] };
    const floor = sketchFloor([wall(loop(4, 3, 12, 9)), big, small], SIZE);
    for (const [x, y] of [[6, 5], [7, 5], [6, 6], [7, 6]] as const) expect(floor.isFloor(x, y)).toBe(false);
    expect(floor.isFloor(10, 4)).toBe(true);
    expect(floor.boulders).toHaveLength(1);
    expect(floor.boulders[0]!.x).toBeCloseTo(10.5, 1);
  });

  it('drops a boulder drawn on rock', () => {
    const outside: SketchStroke = { pen: 'rock', points: [{ x: 20.3, y: 12.4 }, { x: 20.5, y: 12.6 }] };
    expect(sketchFloor([wall(loop(4, 3, 12, 9)), outside], SIZE).boulders).toEqual([]);
  });
});

describe('the dungeon a sketch makes', () => {
  it('is nothing without floor', () => {
    expect(sketchModel([], 'cave', SIZE)).toBeNull();
    expect(sketchModel([wall([{ x: 3, y: 3 }, { x: 9, y: 3 }])], 'cave', SIZE)).toBeNull();
  });

  it('is a cave or a building of one floor on the whole sheet', () => {
    const strokes = [wall(loop(4, 3, 12, 9))];
    const cave = sketchModel(strokes, 'cave', SIZE)!;
    const building = sketchModel(strokes, 'building', SIZE)!;
    expect(cave.floors).toHaveLength(1);
    expect(cave.floors[0]!.cave).toBeDefined();
    expect(cave.theme).toBe('cavern');
    expect(building.floors[0]!.cave).toBeUndefined();
    expect(cave.frame).toEqual({ x: 0, y: 0, w: 32, h: 18 });
    expect(cave.seed).toBe(sketchModel(strokes, 'cave', SIZE)!.seed);
  });

  it('has a room per piece of floor, ids as indices', () => {
    const model = sketchModel([wall(loop(4, 3, 10, 9)), wall(loop(14, 3, 20, 9))], 'building', SIZE)!;
    const { rooms } = model.floors[0]!;
    expect(rooms.map((room) => room.id)).toEqual([0, 1]);
    expect(rooms.map((room) => room.cells!.length)).toEqual([36, 36]);
  });

  it('is drawn 16:9 whatever its floor, and only a framed dungeon is', () => {
    const model = sketchModel([wall(loop(4, 3, 7, 6))], 'cave', SIZE)!;
    expect(mapLayout(model, 150)).toMatchObject({ originCell: { x: 0, y: 0 }, widthPx: 4800, heightPx: 2700 });
    const { frame: _frame, ...free } = model;
    expect(mapLayout({ ...emptyModel(1), ...free }, 150).widthPx).not.toBe(4800);
  });

  it('joins two rooms through the wall between them with a door or an open passage', () => {
    const strokes = [wall(loop(4, 3, 12, 9)), wall([{ x: 8.5, y: 3 }, { x: 8.5, y: 9 }])];
    for (const pen of ['door', 'opening'] as const) {
      const model = sketchModel([...strokes, { pen, points: [{ x: 8.2, y: 5.5 }, { x: 8.8, y: 5.5 }] }], 'building', SIZE)!;
      const floor = model.floors[0]!;
      expect(floor.rooms).toHaveLength(2);
      expect(floor.doors).toEqual([{ x: 8, y: 5, dir: { x: 1, y: 0 }, kind: pen, from: 0, to: 1 }]);
    }
  });

  it('closes a hallway off with a door, and leaves it open under an open passage', () => {
    // Two rooms joined by a hallway one square wide
    const outline = wall([
      { x: 4, y: 3 }, { x: 9, y: 3 }, { x: 9, y: 5 }, { x: 14, y: 5 }, { x: 14, y: 3 }, { x: 19, y: 3 }, { x: 19, y: 9 },
      { x: 14, y: 9 }, { x: 14, y: 6 }, { x: 9, y: 6 }, { x: 9, y: 9 }, { x: 4, y: 9 }, { x: 4, y: 3 },
    ]);
    const open = sketchModel([outline, { pen: 'opening', points: [{ x: 11.5, y: 5.2 }, { x: 11.5, y: 5.8 }] }], 'cave', SIZE)!;
    expect(open.floors[0]!.rooms).toHaveLength(1);
    expect(open.floors[0]!.doors).toEqual([]);
    const closed = sketchModel([outline, { pen: 'door', points: [{ x: 11.5, y: 5.2 }, { x: 11.5, y: 5.8 }] }], 'cave', SIZE)!;
    const floor = closed.floors[0]!;
    expect(floor.rooms).toHaveLength(2);
    expect(floor.doors).toHaveLength(1);
    expect(floor.doors[0]).toMatchObject({ x: 11, y: 5, kind: 'door', dir: { x: 1, y: 0 } });
    expect(new Set([floor.doors[0]!.from, floor.doors[0]!.to])).toEqual(new Set([0, 1]));
    expect(floor.rooms.some((room) => room.cells!.some((c) => c.x === 11 && c.y === 5))).toBe(false);
  });

  it('makes an entrance of a mark on the outer wall, drawn from inside or outside', () => {
    const strokes = [wall(loop(4, 3, 12, 9))];
    for (const y of [2.6, 3.3]) {
      const model = sketchModel([...strokes, { pen: 'opening', points: [{ x: 6.2, y }, { x: 6.8, y }] }], 'building', SIZE)!;
      expect(model.floors[0]!.doors).toEqual([{ x: 6, y: 2, dir: { x: 0, y: 1 }, kind: 'opening', from: null, to: 0 }]);
    }
  });

  it('puts a boulder in the room it lies in', () => {
    const model = sketchModel([wall(loop(4, 3, 12, 9)), { pen: 'rock', points: [{ x: 10.4, y: 4.4 }, { x: 10.6, y: 4.6 }] }], 'cave', SIZE)!;
    expect(model.floors[0]!.props).toMatchObject([{ kind: 'boulder', room: 0 }]);
  });
});

describe('a sketched dungeon in the generator', () => {
  const strokes: SketchStroke[] = [
    wall(loop(4, 3, 12, 9)),
    wall([{ x: 8.5, y: 3 }, { x: 8.5, y: 9 }]),
    { pen: 'door', points: [{ x: 8.5, y: 5.5 }] },
    { pen: 'opening', points: [{ x: 6.5, y: 2.5 }] },
  ];

  for (const kind of ['cave', 'building'] as const) {
    it(`draws a ${kind}'s floor where it was sketched and walls it round`, () => {
      const model = sketchModel(strokes, kind, SIZE)!;
      const { floors } = visibleFloor(model, DEFAULT_VIEW);
      for (const room of model.floors[0]!.rooms) for (const c of room.cells!) expect(inside(floors, c.x + 0.5, c.y + 0.5)).toBe(true);
      expect(inside(floors, 20.5, 12.5)).toBe(false);
      const placement = { originCell: mapLayout(model, 100).originCell, pxPerCell: 100 };
      const { walls, unplaced } = dungeonWalls(model, INK, DEFAULT_VIEW, placement);
      expect(unplaced).toBe(0);
      const all = Object.values(walls);
      expect(all.filter((w) => w.type === 'door')).toHaveLength(1);
      expect(all.filter((w) => w.type === 'solid').length).toBeGreaterThan(8);
      // Every wall lies on the sheet
      for (const w of all) for (const p of [w.p1, w.p2]) expect(p.x >= 0 && p.x <= 3200 && p.y >= 0 && p.y <= 1800).toBe(true);
    });
  }

  it('survives the way to the worker', () => {
    const model = sketchModel(strokes, 'cave', SIZE)!;
    expect(JSON.parse(JSON.stringify(model))).toEqual(model);
  });
});

describe('the inks', () => {
  it('name their pens', () => {
    for (const pen of ['wall', 'rock', 'opening', 'door'] as const) expect(penOfInk(SKETCH_INKS[pen].toUpperCase())).toBe(pen);
    expect(penOfInk('#123456')).toBeNull();
  });
});

describe('the sheet\'s sizes', () => {
  it('are all 16:9, with squares of whole pixels that fill the one picture', () => {
    for (const size of SKETCH_SIZES) {
      const { columns, rows } = SKETCH_SHEETS[size];
      expect(columns * 9).toBe(rows * 16);
      expect(Number.isInteger(sketchCellPx(size))).toBe(true);
      expect([columns * sketchCellPx(size), rows * sketchCellPx(size)]).toEqual([SKETCH_SHEET_PX.width, SKETCH_SHEET_PX.height]);
    }
  });

  it('read one drawn loop as fewer or more squares of floor', () => {
    // A loop over the middle half of the sheet, in pixels of its picture
    const loop = [[840, 472], [2520, 472], [2520, 1418], [840, 1418], [840, 472]] as const;
    const floors = SKETCH_SIZES.map((size) => {
      const cell = sketchCellPx(size);
      return sketchModel([{ pen: 'wall', points: loop.map(([x, y]) => ({ x: x / cell, y: y / cell })) }], 'building', SKETCH_SHEETS[size])?.floors[0]?.rooms[0]?.cells?.length ?? 0;
    });
    expect(floors[0]).toBeGreaterThan(0);
    expect(floors[1]).toBeGreaterThan(floors[0]! * 3);
    expect(floors[2]).toBeGreaterThan(floors[1]! * 2);
  });
});

describe('the eraser', () => {
  it('takes a line it passes within reach of, anywhere along it, and no line beyond', () => {
    const line = [{ x: 2, y: 2 }, { x: 10, y: 2 }, { x: 10, y: 8 }];
    expect(lineNear(line, { x: 6, y: 2.3 }, 0.5)).toBe(true);
    expect(lineNear(line, { x: 10.4, y: 5 }, 0.5)).toBe(true);
    expect(lineNear(line, { x: 6, y: 3 }, 0.5)).toBe(false);
    expect(lineNear(line, { x: 1, y: 2 }, 0.5)).toBe(false);
    expect(lineNear([{ x: 4, y: 4 }], { x: 4.2, y: 4 }, 0.5)).toBe(true);
    expect(lineNear([], { x: 0, y: 0 }, 5)).toBe(false);
  });
});
