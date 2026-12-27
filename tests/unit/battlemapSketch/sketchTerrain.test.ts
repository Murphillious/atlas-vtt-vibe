import { describe, expect, it } from 'vitest';
import { sketchSheet, type SheetPoint, type SketchBrush, type SketchStroke } from '../../../src/app/battlemapSketch/sketchInks';
import { sketchModel } from '../../../src/app/battlemapSketch/sketchModel';
import { signedArea2 } from '../../../src/app/dungeons/render/geometry';

const signedArea = (ring: readonly SheetPoint[]): number => signedArea2(ring) / 2;

const SIZE = sketchSheet('55', 1.5);
const mark = (brush: SketchBrush, points: SheetPoint[]): SketchStroke => ({ pen: 'brush', brush, points });
const box = (x0: number, y0: number, x1: number, y1: number): SheetPoint[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }, { x: x0, y: y0 }];
const room: SketchStroke = { pen: 'wall', points: box(4, 3, 16, 12) };
const keys = (cells: readonly SheetPoint[]): string[] => cells.map((c) => `${c.x},${c.y}`).sort();
const floorOf = (strokes: SketchStroke[], kind: 'fortress' | 'cavern' = 'fortress') => sketchModel([room, ...strokes], kind, SIZE)!.floors[0]!;

describe('the height brushes', () => {
  it('lay a dais as a platform a step up on the squares a drawn shape covers', () => {
    const [dais, ...more] = floorOf([mark('dais', box(6, 5, 9, 7))]).terrain;
    expect(more).toEqual([]);
    expect(dais).toMatchObject({ id: 0, kind: 'platform', room: 0, name: 'dungeon.terrain.platform', traits: { elevation: 1 } });
    expect(keys(dais!.cells)).toEqual(keys([{ x: 6, y: 5 }, { x: 7, y: 5 }, { x: 8, y: 5 }, { x: 6, y: 6 }, { x: 7, y: 6 }, { x: 8, y: 6 }]));
  });

  it('lay a pit on the one square under a dot, and a trench on the squares a line passes', () => {
    const [pit, trench] = floorOf([mark('pit', [{ x: 6.4, y: 5.6 }]), mark('pit', [{ x: 8.5, y: 9.5 }, { x: 12.5, y: 9.5 }])]).terrain;
    expect(pit).toMatchObject({ kind: 'pit', cells: [{ x: 6, y: 5 }], traits: { hazard: 'pit', elevation: -2 } });
    expect(keys(trench!.cells)).toEqual(keys([8, 9, 10, 11, 12].map((x) => ({ x, y: 9 }))));
  });

  it('lay nothing in the rock, and never two pieces on one square', () => {
    const terrain = floorOf([mark('pit', [{ x: 1.5, y: 1.5 }]), mark('dais', [{ x: 13.5, y: 6.5 }, { x: 19.5, y: 6.5 }]), mark('pit', [{ x: 14.5, y: 6.5 }])]).terrain;
    expect(terrain.map((piece) => piece.kind)).toEqual(['platform']);
    expect(Math.max(...terrain[0]!.cells.map((c) => c.x))).toBeLessThan(16);
    expect(terrain[0]!.cells.every((c) => c.y === 6)).toBe(true);
  });

  it('cut an island out of a pool as a ring wound the other way, its squares dry', () => {
    const pool = mark('water', box(6, 5, 13, 10));
    const flooded = floorOf([pool], 'cavern');
    const floor = floorOf([pool, mark('island', box(8, 6, 10, 8))], 'cavern');
    expect(flooded.water).toHaveLength(1);
    expect(floor.water).toHaveLength(2);
    const [shore, island] = [...floor.water].sort((a, b) => Math.abs(signedArea(b.outline)) - Math.abs(signedArea(a.outline)));
    expect(Math.sign(signedArea(shore!.outline))).toBe(-Math.sign(signedArea(island!.outline)));
    expect(Math.abs(signedArea(island!.outline))).toBeCloseTo(4, 1);
    const dry = keys([{ x: 8, y: 6 }, { x: 9, y: 6 }, { x: 8, y: 7 }, { x: 9, y: 7 }]);
    expect(keys(flooded.waterCells).filter((key) => dry.includes(key))).toEqual(dry);
    expect(keys(floor.waterCells).filter((key) => dry.includes(key))).toEqual([]);
    expect(floor.waterCells).toHaveLength(flooded.waterCells.length - 4);
  });

  it('reshape the shore where an island reaches it, and change nothing where there is no water', () => {
    const bitten = floorOf([mark('water', box(6, 5, 13, 10)), mark('island', box(5, 6, 8, 8))], 'cavern');
    expect(bitten.water).toHaveLength(1);
    expect(Math.abs(signedArea(bitten.water[0]!.outline))).toBeCloseTo(35 - 4, 1);
    expect(floorOf([mark('island', [{ x: 8.5, y: 7.5 }])], 'cavern')).toMatchObject({ water: [], waterCells: [], terrain: [] });
  });
});

describe('paint by squares', () => {
  const paint = (stroke: SketchStroke): SketchStroke => ({ ...stroke, cells: true });
  const run = (y: number, x0: number, x1: number): SheetPoint[] => [{ x: x0 + 0.5, y: y + 0.4 }, { x: x1 + 0.5, y: y + 0.6 }];

  it('with the wall pen makes floor of every square the line passes, and none of the sheet\'s outermost', () => {
    const model = sketchModel([paint({ pen: 'wall', points: [{ x: 0.5, y: 5.5 }, { x: 6.5, y: 5.5 }, { x: 6.5, y: 8.5 }] })], 'fortress', SIZE)!;
    expect(keys(model.floors[0]!.rooms.flatMap((each) => each.cells ?? []))).toEqual(keys([1, 2, 3, 4, 5, 6].map((x) => ({ x, y: 5 })).concat([6, 7, 8].map((y) => ({ x: 6, y })))));
  });

  it('with the rock pen makes rock of the squares it passes, where a line by hand would be a boulder', () => {
    const line: SketchStroke = { pen: 'rock', points: run(7, 8, 10) };
    const cells = (strokes: SketchStroke[]) => keys(floorOf(strokes).rooms.flatMap((each) => each.cells ?? []));
    const gone = [8, 9, 10].map((x) => `${x},7`).sort();
    expect(cells([line]).filter((key) => gone.includes(key))).toEqual(gone);
    expect(cells([paint(line)]).filter((key) => gone.includes(key))).toEqual([]);
    expect(floorOf([paint(line)]).props).toEqual([]);
  });

  it('fills the squares it passes with water, a dais or a pit, and sets one piece on each with the other brushes', () => {
    const floor = floorOf([paint(mark('water', run(5, 6, 8))), paint(mark('pit', [...run(9, 6, 8), { x: 6.5, y: 9.5 }])), paint(mark('foliage', run(7, 10, 12)))], 'cavern');
    expect(keys(floor.waterCells)).toEqual(keys([6, 7, 8].map((x) => ({ x, y: 5 }))));
    expect(floor.water).toHaveLength(1);
    expect(Math.abs(signedArea(floor.water[0]!.outline))).toBeCloseTo(3, 5);
    expect(floor.terrain.map((piece) => keys(piece.cells))).toEqual([keys([6, 7, 8].map((x) => ({ x, y: 9 })))]);
    expect(floor.trees?.map((tree) => ({ x: tree.x, y: tree.y }))).toEqual([10, 11, 12].map((x) => ({ x: x + 0.5, y: 7.5 })));
  });

  it('cuts an island of whole squares out of painted water', () => {
    const floor = floorOf([paint(mark('water', [{ x: 6.5, y: 5.5 }, { x: 8.5, y: 5.5 }, { x: 8.5, y: 7.5 }, { x: 6.5, y: 7.5 }, { x: 6.5, y: 6.5 }, { x: 7.5, y: 6.5 }])), paint(mark('island', [{ x: 7.5, y: 6.5 }]))], 'cavern');
    expect(floor.waterCells).toHaveLength(8);
    expect(keys(floor.waterCells)).not.toContain('7,6');
  });
});
