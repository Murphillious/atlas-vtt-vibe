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

const area = (rings: readonly (readonly SheetPoint[])[]): number => Math.abs(rings.reduce((sum, ring) => sum + signedArea(ring), 0));

describe('the height brushes', () => {
  it('lay raised ground in the shape it was drawn, of slabs in a built place and of earth in a cave', () => {
    const shape = [{ x: 6, y: 5 }, { x: 9, y: 5 }, { x: 9, y: 7 }, { x: 7.5, y: 8 }, { x: 6, y: 7 }, { x: 6, y: 5 }];
    const [dais, ...more] = floorOf([mark('dais', shape)]).terrain;
    expect(more).toEqual([]);
    expect(dais).toMatchObject({ id: 0, kind: 'platform', room: 0, name: 'dungeon.terrain.platform', traits: { elevation: 1 }, drawn: { make: 'stone' } });
    expect(area(dais!.drawn!.rings)).toBeCloseTo(7.5, 1);
    expect(keys(dais!.cells)).toEqual(keys([{ x: 6, y: 5 }, { x: 7, y: 5 }, { x: 8, y: 5 }, { x: 6, y: 6 }, { x: 7, y: 6 }, { x: 8, y: 6 }, { x: 7, y: 7 }]));
    expect(floorOf([mark('dais', shape)], 'cavern').terrain[0]!.drawn!.make).toBe('earth');
    expect(floorOf([mark('platform', shape)], 'cavern').terrain[0]!.drawn!.make).toBe('stone');
  });

  it('give a pit its form: earth or dressed stone with a bottom, a bottom deep in the dark, or none', () => {
    const forms = (['pit', 'stonePit', 'darkPit', 'hole'] as const).map((brush, at) => mark(brush, box(5 + at * 2.5, 5, 7 + at * 2.5, 7)));
    const terrain = floorOf(forms).terrain;
    expect(terrain.map((piece) => [piece.kind, piece.drawn?.make, piece.drawn?.bottom, piece.traits.hazard])).toEqual([
      ['pit', 'earth', 'pit', 'pit'],
      ['pit', 'stone', 'pit', 'pit'],
      ['pit', 'earth', 'deep', 'pit'],
      ['pit', 'earth', 'void', 'chasm'],
    ]);
    expect(terrain[3]!.name).toBe('dungeon.terrain.chasm');
  });

  it('lay a round pit under a dot, and a trench a square wide along a line, a ravine wider', () => {
    const [pit, trench, ravine] = floorOf([mark('pit', [{ x: 6.4, y: 5.6 }]), mark('pit', [{ x: 8.5, y: 9.5 }, { x: 12.5, y: 9.5 }]), mark('hole', [{ x: 8.5, y: 6.5 }, { x: 12.5, y: 6.5 }])]).terrain;
    expect(pit!.cells).toEqual([{ x: 6, y: 5 }]);
    expect(area(pit!.drawn!.rings)).toBeGreaterThan(0.5);
    expect(area(pit!.drawn!.rings)).toBeLessThan(0.7);
    const breadth = (rings: readonly (readonly SheetPoint[])[]): number => Math.max(...rings.flat().map((p) => p.y)) - Math.min(...rings.flat().map((p) => p.y));
    expect(breadth(trench!.drawn!.rings)).toBeCloseTo(1, 1);
    expect(breadth(ravine!.drawn!.rings)).toBeCloseTo(1.5, 1);
    expect(keys(trench!.cells)).toEqual(keys([8, 9, 10, 11, 12].map((x) => ({ x, y: 9 }))));
  });

  it('fill a long rectangle as a shape, where a line as long is a trench', () => {
    const [pit, platform] = floorOf([mark('platform', box(5, 4, 13, 6)), mark('stonePit', box(5, 8, 13, 9.5))]).terrain;
    expect(area(pit!.drawn!.rings)).toBeCloseTo(12, 1);
    expect(platform!.drawn!.rings).toHaveLength(1);
    expect(area(platform!.drawn!.rings)).toBeCloseTo(16, 1);
    const pool = floorOf([mark('water', box(5, 4, 13, 6))], 'cavern').water;
    expect(pool).toHaveLength(1);
    expect(Math.abs(signedArea(pool[0]!.outline))).toBeCloseTo(16, 1);
  });

  it('lay nothing in the rock, and end a shape at the wall', () => {
    const terrain = floorOf([mark('pit', [{ x: 1.5, y: 1.5 }]), mark('dais', box(13, 6, 19, 8))]).terrain;
    expect(terrain.map((piece) => piece.kind)).toEqual(['platform']);
    expect(Math.max(...terrain[0]!.drawn!.rings.flat().map((p) => p.x))).toBeLessThanOrEqual(16);
    expect(Math.max(...terrain[0]!.cells.map((c) => c.x))).toBeLessThan(16);
  });

  it('raise a rise drawn within a rise a step higher each, the lowest first', () => {
    const terrain = floorOf([mark('dais', box(7, 6, 9, 8)), mark('dais', box(5, 4, 13, 10)), mark('dais', box(6, 5, 11, 9))], 'cavern').terrain;
    expect(terrain.map((piece) => [piece.traits.elevation, Math.round(area(piece.drawn!.rings))])).toEqual([[1, 48], [2, 20], [3, 4]]);
    expect(terrain.map((piece) => piece.id)).toEqual([0, 1, 2]);
  });

  it('cut a pit dug into a platform out of it, so the pit shows', () => {
    const terrain = floorOf([mark('platform', box(5, 4, 11, 9)), mark('stonePit', box(6, 5, 8, 7))]).terrain;
    const platform = terrain.find((piece) => piece.kind === 'platform')!;
    expect(platform.drawn!.rings).toHaveLength(2);
    expect(area(platform.drawn!.rings)).toBeCloseTo(30 - 4, 1);
  });

  it('lay steps over the box of their mark, up the way it was drawn, or down where the mark says so', () => {
    const along = [{ x: 6, y: 6.5 }, { x: 9, y: 6.5 }];
    const steps = (stroke: SketchStroke) => floorOf([stroke]).terrain[0]!;
    const up = steps(mark('woodSteps', along));
    expect(up).toMatchObject({ kind: 'platform', name: 'dungeon.steps', drawn: { steps: { down: { x: -1, y: 0 }, of: 'wood' } } });
    expect(up.drawn!.rings).toEqual([[{ x: 6, y: 6 }, { x: 9, y: 6 }, { x: 9, y: 7 }, { x: 6, y: 7 }]]);
    expect(steps({ ...mark('woodSteps', along), flip: true }).drawn!.steps!.down).toEqual({ x: 1, y: 0 });
    expect(steps(mark('woodSteps', [...along].reverse())).drawn!.steps!.down).toEqual({ x: 1, y: 0 });
    expect(steps(mark('stoneSteps', box(6, 5, 8, 9))).drawn).toMatchObject({ rings: [[{ x: 6, y: 5 }, { x: 8, y: 5 }, { x: 8, y: 9 }, { x: 6, y: 9 }]], steps: { down: { x: 0, y: -1 }, of: 'stone' } });
    expect(floorOf([mark('earthSteps', [{ x: 6.5, y: 6.5 }])]).terrain).toEqual([]);
  });

  it('lay turned steps across the shorter side of their mark, so a flight is wider than it is long', () => {
    const steps = (stroke: SketchStroke) => floorOf([stroke]).terrain[0]!.drawn!;
    const broad = box(6, 6, 10, 7);
    expect(steps(mark('stoneSteps', broad)).steps!.down).toEqual({ x: -1, y: 0 });
    expect(steps({ ...mark('stoneSteps', broad), turn: true })).toMatchObject({ rings: [[{ x: 6, y: 6 }, { x: 10, y: 6 }, { x: 10, y: 7 }, { x: 6, y: 7 }]], steps: { down: { x: 0, y: -1 } } });
    expect(steps({ ...mark('stoneSteps', broad), turn: true, flip: true }).steps!.down).toEqual({ x: 0, y: 1 });
    const fromBelow = [{ x: 10, y: 7 }, { x: 6, y: 7 }, { x: 6, y: 6 }, { x: 10, y: 6 }, { x: 10, y: 7 }];
    expect(steps({ ...mark('stoneSteps', fromBelow), turn: true }).steps!.down).toEqual({ x: 0, y: 1 });
  });

  it('keep steps out of the count of rises, and draw them last', () => {
    const terrain = floorOf([mark('stoneSteps', box(10, 6, 12, 7)), mark('dais', box(5, 4, 11, 9)), mark('dais', box(6, 5, 9, 8))]).terrain;
    expect(terrain.map((piece) => piece.traits.elevation)).toEqual([1, 2, 0]);
    expect(terrain[2]!.drawn!.steps).toBeDefined();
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

  it('reshape the shore where an island reaches it', () => {
    const bitten = floorOf([mark('water', box(6, 5, 13, 10)), mark('island', box(5, 6, 8, 8))], 'cavern');
    expect(bitten.water).toHaveLength(1);
    expect(Math.abs(signedArea(bitten.water[0]!.outline))).toBeCloseTo(35 - 4, 1);
  });

  it('make an island a rise of earth with its edge drawn, in or out of water and in any theme', () => {
    const dry = floorOf([mark('island', box(8, 6, 10, 8))]);
    expect(dry).toMatchObject({ water: [], waterCells: [] });
    expect(dry.terrain).toMatchObject([{ kind: 'platform', traits: { elevation: 1 }, drawn: { make: 'earth' } }]);
    expect(floorOf([mark('water', box(6, 5, 13, 10)), mark('island', box(8, 6, 10, 8))], 'cavern').terrain).toMatchObject([{ kind: 'platform', drawn: { make: 'earth' } }]);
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
