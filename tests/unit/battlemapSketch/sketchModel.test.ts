import { describe, expect, it } from 'vitest';
import { sketchSheet, SKETCH_KINDS, SKETCH_DISPLAYS, SKETCH_GRID, sketchMapCellPx, steppedGrid, type SketchKind, SKETCH_SHEET_PX, sketchCellPx, markOfInk, SKETCH_INKS, type SheetPoint, type SketchStroke, SKETCH_BRUSHES, SKETCH_BRUSH_INKS, type SketchBrush } from '../../../src/app/battlemapSketch/sketchInks';
import { lineNear } from '../../../src/app/battlemapSketch/sketchErase';
import { sketchScenery } from '../../../src/app/battlemapSketch/sketchBrushes';
import { sketchModel } from '../../../src/app/battlemapSketch/sketchModel';
import { sketchFloor } from '../../../src/app/battlemapSketch/sketchRaster';
import { mapLayout } from '../../../src/app/dungeons/render/layoutSize';
import { shapeDistance, type FloorShape } from '../../../src/app/dungeons/render/geometry';
import { visibleFloor } from '../../../src/app/dungeons/render/visibleDungeon';
import { dungeonWalls } from '../../../src/app/dungeons/scene/toWalls';
import { DEFAULT_VIEW } from '../../../src/app/dungeons/style';
import { dungeonStyle } from '../../../src/app/dungeons/styleCatalog';
import { emptyModel } from '../../fixtures/dungeonModelBuilder';

const SIZE = sketchSheet('55', 1.5);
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
    expect(sketchModel([], 'cavern', SIZE)).toBeNull();
    expect(sketchModel([wall([{ x: 3, y: 3 }, { x: 9, y: 3 }])], 'cavern', SIZE)).toBeNull();
  });

  it('is a cave or a building of one floor on the whole sheet', () => {
    const strokes = [wall(loop(4, 3, 12, 9))];
    const cave = sketchModel(strokes, 'cavern', SIZE)!;
    const building = sketchModel(strokes, 'fortress', SIZE)!;
    expect(cave.floors).toHaveLength(1);
    expect(cave.floors[0]!.cave).toBeDefined();
    expect(cave.theme).toBe('cavern');
    expect(building.floors[0]!.cave).toBeUndefined();
    expect(cave.frame).toEqual({ x: 0, y: 0, w: 32, h: 18 });
    expect(cave.seed).toBe(sketchModel(strokes, 'cavern', SIZE)!.seed);
  });

  it('has a room per piece of floor, ids as indices', () => {
    const model = sketchModel([wall(loop(4, 3, 10, 9)), wall(loop(14, 3, 20, 9))], 'fortress', SIZE)!;
    const { rooms } = model.floors[0]!;
    expect(rooms.map((room) => room.id)).toEqual([0, 1]);
    expect(rooms.map((room) => room.cells!.length)).toEqual([36, 36]);
  });

  it('is drawn 16:9 whatever its floor, and only a framed dungeon is', () => {
    const model = sketchModel([wall(loop(4, 3, 7, 6))], 'cavern', SIZE)!;
    expect(mapLayout(model, 150)).toMatchObject({ originCell: { x: 0, y: 0 }, widthPx: 4800, heightPx: 2700 });
    const { frame: _frame, ...free } = model;
    expect(mapLayout({ ...emptyModel(1), ...free }, 150).widthPx).not.toBe(4800);
  });

  it('joins two rooms through the wall between them with a door or an open passage', () => {
    const strokes = [wall(loop(4, 3, 12, 9)), wall([{ x: 8.5, y: 3 }, { x: 8.5, y: 9 }])];
    for (const pen of ['door', 'opening'] as const) {
      const model = sketchModel([...strokes, { pen, points: [{ x: 8.2, y: 5.5 }, { x: 8.8, y: 5.5 }] }], 'fortress', SIZE)!;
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
    const open = sketchModel([outline, { pen: 'opening', points: [{ x: 11.5, y: 5.2 }, { x: 11.5, y: 5.8 }] }], 'cavern', SIZE)!;
    expect(open.floors[0]!.rooms).toHaveLength(1);
    expect(open.floors[0]!.doors).toEqual([]);
    const closed = sketchModel([outline, { pen: 'door', points: [{ x: 11.5, y: 5.2 }, { x: 11.5, y: 5.8 }] }], 'cavern', SIZE)!;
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
      const model = sketchModel([...strokes, { pen: 'opening', points: [{ x: 6.2, y }, { x: 6.8, y }] }], 'fortress', SIZE)!;
      expect(model.floors[0]!.doors).toEqual([{ x: 6, y: 2, dir: { x: 0, y: 1 }, kind: 'opening', from: null, to: 0 }]);
    }
  });

  it('puts a boulder in the room it lies in', () => {
    const model = sketchModel([wall(loop(4, 3, 12, 9)), { pen: 'rock', points: [{ x: 10.4, y: 4.4 }, { x: 10.6, y: 4.6 }] }], 'cavern', SIZE)!;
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

  for (const kind of ['cavern', 'fortress', 'mansion'] as const) {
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
    const model = sketchModel(strokes, 'cavern', SIZE)!;
    expect(JSON.parse(JSON.stringify(model))).toEqual(model);
  });
});

describe('the inks', () => {
  it('name their pens', () => {
    for (const pen of ['wall', 'rock', 'opening', 'door'] as const) expect(markOfInk(SKETCH_INKS[pen].toUpperCase())).toEqual({ pen });
    for (const brush of SKETCH_BRUSHES) expect(markOfInk(SKETCH_BRUSH_INKS[brush])).toEqual({ pen: 'brush', brush });
    expect(new Set([...Object.values(SKETCH_INKS), ...Object.values(SKETCH_BRUSH_INKS)]).size).toBe(4 + SKETCH_BRUSHES.length);
    expect(markOfInk('#123456')).toBeNull();
  });
});

describe('the sheet\'s squares', () => {
  it('fill the display at the asked size: 48 × 27 of an inch on 55 inches, always 16:9 on the one picture', () => {
    expect(SIZE).toEqual({ columns: 32, rows: 18 });
    expect(SKETCH_DISPLAYS.map((display) => sketchSheet(display, 1).columns)).toEqual([28, 37, 44, 48, 57]);
    expect([sketchSheet('55', 1), sketchSheet('55', 0.5), sketchSheet('55', 2), sketchSheet('32', 1.25)]).toEqual([{ columns: 48, rows: 27 }, { columns: 96, rows: 54 }, { columns: 24, rows: 13.5 }, { columns: 22, rows: 12.375 }]);
    for (const display of SKETCH_DISPLAYS) {
      for (let grid: number = SKETCH_GRID.least; grid <= SKETCH_GRID.most; grid += SKETCH_GRID.step) {
        const { columns, rows } = sketchSheet(display, grid);
        expect(columns * 9).toBe(rows * 16);
        expect(columns * sketchCellPx(display, grid)).toBeCloseTo(SKETCH_SHEET_PX.width, 6);
        expect(rows * sketchCellPx(display, grid)).toBeCloseTo(SKETCH_SHEET_PX.height, 6);
        // The square is the asked size on the display, as near as whole columns come: within half a square across the display
        expect(Math.abs((Number(display) * 16) / Math.hypot(16, 9) / columns / grid - 1)).toBeLessThanOrEqual(0.5 / (columns - 0.5));
      }
    }
  });

  it('step by a quarter inch, and no further than a sheet can have', () => {
    expect([steppedGrid(1, 1), steppedGrid(1, -1), steppedGrid(1.25, 1), steppedGrid(SKETCH_GRID.least, -1), steppedGrid(SKETCH_GRID.most, 1)]).toEqual([1.25, 0.75, 1.5, SKETCH_GRID.least, SKETCH_GRID.most]);
  });

  it('are drawn smaller on the finished map the more of them there are, so its picture stays no wider than 7200 pixels', () => {
    expect([sketchMapCellPx(sketchSheet('55', 1)), sketchMapCellPx(sketchSheet('32', 2)), sketchMapCellPx(sketchSheet('65', 1)), sketchMapCellPx(sketchSheet('65', 0.5))]).toEqual([150, 150, 126, 64]);
    for (const display of SKETCH_DISPLAYS) {
      for (let grid: number = SKETCH_GRID.least; grid <= SKETCH_GRID.most; grid += SKETCH_GRID.step) {
        const sheet = sketchSheet(display, grid);
        expect(sheet.columns * sketchMapCellPx(sheet)).toBeLessThanOrEqual(7300);
      }
    }
  });

  it('read one drawn loop as fewer or more squares of floor', () => {
    // A loop over the middle half of the sheet, in pixels of its picture
    const loop = [[840, 472], [2520, 472], [2520, 1418], [840, 1418], [840, 472]] as const;
    const floors = [3, 1.5, 1].map((grid) => {
      const cell = sketchCellPx('55', grid);
      return sketchModel([{ pen: 'wall', points: loop.map(([x, y]) => ({ x: x / cell, y: y / cell })) }], 'fortress', sketchSheet('55', grid))?.floors[0]?.rooms[0]?.cells?.length ?? 0;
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

describe('brush marks', () => {
  const mark = (brush: SketchBrush, points: SheetPoint[]): SketchStroke => ({ pen: 'brush', brush, points });
  const outline: SketchStroke = { pen: 'wall', points: [{ x: 4, y: 3 }, { x: 16, y: 3 }, { x: 16, y: 12 }, { x: 4, y: 12 }, { x: 4, y: 3 }] };

  it('of foliage are a bush for a dot, and one tree as large as a scribble that is about as wide as tall', () => {
    expect(sketchScenery([mark('foliage', [{ x: 5.2, y: 6.1 }])], SIZE).trees).toEqual([{ x: 5.2, y: 6.1, radius: 0.5 }]);
    expect(sketchScenery([mark('foliage', [{ x: 10, y: 4 }, { x: 14, y: 4.5 }, { x: 13, y: 8 }, { x: 10.5, y: 7 }, { x: 10, y: 4 }])], SIZE).trees).toEqual([{ x: 12, y: 6, radius: 2 }]);
    expect(sketchScenery([mark('foliage', [{ x: 0, y: 0 }, { x: 30, y: 0 }, { x: 30, y: 17 }, { x: 0, y: 17 }])], SIZE).trees[0]?.radius).toBe(3.5);
  });

  it('of foliage are a row of bushes along a long mark, each a little different, the same every time', () => {
    const line = [mark('foliage', [{ x: 4, y: 10 }, { x: 13, y: 10.4 }])];
    const row = sketchScenery(line, SIZE).trees;
    expect(row.length).toBe(11);
    expect(row.every((bush) => bush.radius >= 0.4 && bush.radius <= 0.65 && Math.abs(bush.y - 10.2) <= 0.25)).toBe(true);
    expect(new Set(row.map((bush) => bush.radius)).size).toBeGreaterThan(5);
    expect(sketchScenery(line, SIZE).trees).toEqual(row);
  });

  it('are nothing without the brush pen, and never a wall, rock or door', () => {
    const bare = sketchModel([outline], 'cavern', SIZE)!;
    const grown = sketchModel([outline, mark('foliage', [{ x: 8.5, y: 7.5 }]), mark('foliage', [{ x: 20, y: 5 }, { x: 22, y: 5.5 }, { x: 21, y: 7 }, { x: 20, y: 5 }])], 'cavern', SIZE)!;
    expect(grown.floors[0]!.trees).toEqual([{ x: 8.5, y: 7.5, radius: 0.5 }, { x: 21, y: 6, radius: 1 }]);
    expect(grown.floors[0]!.rooms).toEqual(bare.floors[0]!.rooms);
    expect(grown.floors[0]!.doors).toEqual([]);
    expect(bare.floors[0]!).toMatchObject({ trees: [], columns: [], water: [], waterCells: [] });
    expect(sketchScenery([{ pen: 'wall', brush: 'statue', points: [{ x: 8, y: 8 }] }], SIZE)).toEqual({ trees: [], props: [], columns: [], water: [], islands: [] });
  });

  it('set the pieces of the generator on the floor, one for a dot and a row along a line, and none in the rock', () => {
    const model = sketchModel([outline, mark('statue', [{ x: 8.5, y: 7.5 }]), mark('mushrooms', [{ x: 6, y: 10.5 }, { x: 12, y: 10.5 }]), mark('well', [{ x: 25.5, y: 4.5 }])], 'fortress', SIZE)!;
    const props = model.floors[0]!.props;
    expect(props.map((prop) => prop.kind)).toEqual(['statue', 'mushrooms', 'mushrooms', 'mushrooms', 'mushrooms', 'mushrooms']);
    expect(props[0]).toMatchObject({ x: 8.5, y: 7.5, scale: 1, room: 0 });
    expect(props.slice(1).map((prop) => prop.x)).toEqual([6, 7.5, 9, 10.5, 12]);
  });

  it('of the pillar brush are columns, of the water brush pools whose squares of floor are under water', () => {
    const model = sketchModel([outline, mark('pillar', [{ x: 6.5, y: 5.5 }]), mark('pillar', [{ x: 1.5, y: 1.5 }]), mark('water', [{ x: 12.5, y: 8.5 }]), mark('water', [{ x: 8, y: 6 }, { x: 11, y: 6 }, { x: 11, y: 9 }, { x: 8, y: 9 }, { x: 8, y: 6 }])], 'cavern', SIZE)!;
    const floor = model.floors[0]!;
    expect(floor.columns).toEqual([{ x: 6.5, y: 5.5, radius: 0.35, square: false, shattered: false }]);
    expect(floor.water.map((pool) => pool.outline.length).sort((a, b) => a - b)).toEqual([4, 20]);
    expect(floor.waterCells).toEqual(expect.arrayContaining([{ x: 12, y: 8 }, { x: 8, y: 6 }, { x: 10, y: 8 }]));
    expect(floor.waterCells.length).toBe(10);
  });
});

describe('the four themes', () => {
  const two: SketchStroke[] = [
    { pen: 'wall', points: [{ x: 3, y: 3 }, { x: 9, y: 3 }, { x: 9, y: 9 }, { x: 3, y: 9 }, { x: 3, y: 3 }] },
    { pen: 'wall', points: [{ x: 9, y: 3 }, { x: 15, y: 3 }, { x: 15, y: 9 }, { x: 9, y: 9 }] },
    { pen: 'door', points: [{ x: 9.5, y: 5.5 }] },
  ];

  it('are the generator\u2019s themes, each with the floor its renderer reads', () => {
    const made = Object.fromEntries(SKETCH_KINDS.map((kind) => [kind, sketchModel(two, kind, SIZE)!]));
    expect(SKETCH_KINDS.map((kind) => made[kind]!.theme)).toEqual(['fortress', 'mansion', 'cavern', 'forest']);
    const flags = (kind: SketchKind): unknown[] => [made[kind]!.floors[0]!.cave !== undefined, made[kind]!.floors[0]!.forest, made[kind]!.floors[0]!.walls];
    expect([flags('fortress'), flags('mansion'), flags('cavern'), flags('forest')]).toEqual([[false, undefined, undefined], [false, undefined, 'edges'], [true, undefined, undefined], [true, true, undefined]]);
  });

  it('give a mansion its door on the edge of a square, the square floor of the room it leads into', () => {
    const fortress = sketchModel(two, 'fortress', SIZE)!.floors[0]!;
    const mansion = sketchModel(two, 'mansion', SIZE)!.floors[0]!;
    expect(fortress.doors).toEqual([{ x: 9, y: 5, dir: { x: 1, y: 0 }, kind: 'door', from: 0, to: 1 }]);
    expect(mansion.doors).toEqual([{ x: 8, y: 5, dir: { x: 1, y: 0 }, kind: 'door', from: 0, to: 1, edge: true }]);
    expect(mansion.rooms[1]!.cells).toContainEqual({ x: 9, y: 5 });
    expect(fortress.rooms[1]!.cells).not.toContainEqual({ x: 9, y: 5 });
  });

  it('give a forest no door: a way marked through the trees joins the glades', () => {
    const forest = sketchModel(two, 'forest', SIZE)!.floors[0]!;
    expect(forest.doors).toEqual([]);
    expect(forest.rooms).toHaveLength(1);
    expect(forest.rooms[0]!.cells).toContainEqual({ x: 9, y: 5 });
  });

  it('read a sheet whose last row is part of a square, and frame the map on all of it', () => {
    const sheet = sketchSheet('50', 1);
    const model = sketchModel([{ pen: 'wall', points: [{ x: 3, y: 18 }, { x: 12, y: 18 }, { x: 12, y: 24.6 }, { x: 3, y: 24.6 }, { x: 3, y: 18 }] }], 'fortress', sheet)!;
    expect(model.frame).toEqual({ x: 0, y: 0, w: 44, h: 24.75 });
    expect(Math.max(...model.floors[0]!.rooms[0]!.cells!.map((c) => c.y))).toBe(23);
  });
});
