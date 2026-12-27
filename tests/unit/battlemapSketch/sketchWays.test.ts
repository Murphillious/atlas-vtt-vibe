import { describe, expect, it } from 'vitest';
import { sketchSheet, type SheetPoint, type SketchBrush, type SketchStroke } from '../../../src/app/battlemapSketch/sketchInks';
import { sketchModel } from '../../../src/app/battlemapSketch/sketchModel';
import { wayLine } from '../../../src/app/battlemapSketch/sketchWays';
import { riverBars } from '../../../src/app/dungeons/forest/riverShape';
import { signedArea2 } from '../../../src/app/dungeons/render/geometry';

const SIZE = sketchSheet('55', 1.5);
const mark = (brush: SketchBrush, points: SheetPoint[]): SketchStroke => ({ pen: 'brush', brush, points });
const box = (x0: number, y0: number, x1: number, y1: number): SheetPoint[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }, { x: x0, y: y0 }];
const room: SketchStroke = { pen: 'wall', points: box(4, 3, 20, 13) };
const floorOf = (strokes: SketchStroke[], kind: 'fortress' | 'cavern' | 'forest' = 'cavern') => sketchModel([room, ...strokes], kind, SIZE)!.floors[0]!;
const keys = (cells: readonly SheetPoint[]): string[] => cells.map((c) => `${c.x},${c.y}`).sort();
const across = [{ x: 5, y: 7 }, { x: 19, y: 7 }];

describe('the brushes that lay a way', () => {
  it('lay a river two squares wide along its line, and a stream well under one', () => {
    const river = floorOf([mark('river', across)]);
    expect(river.water).toHaveLength(1);
    const ys = river.water[0]!.outline.map((p) => p.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(2, 1);
    // Its ends are round, a square past where the line began and ended, and stop at the wall
    expect(keys(river.waterCells)).toEqual(keys([6, 7].flatMap((y) => Array.from({ length: 16 }, (_, k) => ({ x: 4 + k, y })))));
    const stream = floorOf([mark('stream', across)]).water[0]!.outline.map((p) => p.y);
    expect(Math.max(...stream) - Math.min(...stream)).toBeCloseTo(0.6, 1);
  });

  it('make one water of a river and the pool it runs through, whose squares stay wet', () => {
    const floor = floorOf([mark('water', box(10, 5, 14, 9)), mark('river', across)]);
    expect(floor.water).toHaveLength(1);
    expect(keys(floor.waterCells)).toContain('11,6');
    expect(keys(floor.waterCells)).toContain('11,8');
    expect(Math.abs(signedArea2(floor.water[0]!.outline)) / 2).toBeGreaterThan(16 + 2 * 9);
  });

  it('lay a cart road with ruts and a footpath without, in any theme, and no way of a dot', () => {
    for (const kind of ['fortress', 'cavern', 'forest'] as const) {
      const roads = floorOf([mark('road', across), mark('path', [{ x: 8, y: 7 }, { x: 8, y: 11 }]), mark('road', [{ x: 9, y: 9 }])], kind).roads!;
      expect(roads.map((road) => [road.width, road.ruts])).toEqual([[2, true], [0.9, false]]);
      expect(roads[0]!.points[0]).toEqual({ x: 5, y: 7 });
      expect(roads[0]!.points[roads[0]!.points.length - 1]).toEqual({ x: 19, y: 7 });
    }
    expect(floorOf([mark('river', [{ x: 9, y: 9 }])]).water).toEqual([]);
  });

  it('round the corners a hand drew and take its tremor out, the ends staying where they were', () => {
    const shaky = Array.from({ length: 81 }, (_, k) => ({ x: 5 + k / 10, y: 7 + (k % 2 === 0 ? 0.06 : -0.06) }));
    const line = wayLine([...shaky, { x: 13, y: 11 }]);
    expect(line[0]).toEqual(shaky[0]);
    expect(line[line.length - 1]).toEqual({ x: 13, y: 11 });
    const turns = line.slice(1, -1).map((p, i) => {
      const [a, b] = [line[i]!, line[i + 2]!];
      return Math.abs(Math.atan2(b.y - p.y, b.x - p.x) - Math.atan2(p.y - a.y, p.x - a.x));
    });
    expect(Math.max(...turns)).toBeLessThan(Math.PI / 4);
  });

  it('lay a foot bridge a square wide and a wood bridge two, straight along the mark at any angle', () => {
    const over = [{ x: 11, y: 7.2 }, { x: 12, y: 6.5 }, { x: 14, y: 7 }];
    const [foot, wood] = floorOf([mark('footBridge', over), mark('woodBridge', [{ x: 8, y: 10 }, { x: 8, y: 12 }]), mark('woodBridge', [{ x: 9, y: 9 }])], 'fortress').bridges!;
    expect(floorOf([mark('footBridge', over), mark('woodBridge', [{ x: 9, y: 9 }])]).bridges).toHaveLength(1);
    expect([foot!.of, foot!.breadth]).toEqual(['wood', 1]);
    expect(foot!.length).toBeCloseTo(Math.hypot(3, 0.2));
    expect(foot!.at).toEqual({ x: 12.5, y: 7.1 });
    expect(foot!.along.x).toBeGreaterThan(0.99);
    expect(wood).toEqual({ at: { x: 8, y: 11 }, along: { x: 0, y: 1 }, length: 2, breadth: 2, of: 'wood' });
  });

  it('lay a stone bridge two squares wide from a line, and as wide as its rectangle up to four', () => {
    const bridges = floorOf([mark('stoneBridge', across), mark('stoneBridge', box(6, 5, 9, 11)), mark('stoneBridge', box(10, 5, 16, 11.4)), mark('stoneBridge', box(12, 9, 17, 10)), mark('woodBridge', box(6, 5, 9, 11))]).bridges!;
    expect(bridges.map((bridge) => [bridge.of, bridge.breadth])).toEqual([['stone', 2], ['stone', 3], ['stone', 4], ['stone', 2], ['wood', 2]]);
    expect(bridges[1]).toMatchObject({ at: { x: 7.5, y: 8 }, along: { x: 0, y: 1 }, length: 6 });
    expect(bridges[3]).toMatchObject({ along: { x: 1, y: 0 }, length: 5 });
  });

  it('make a forest sketch\'s river the Forest\'s own, which runs on off the map from the sheet\'s edge and ends round within it', () => {
    const floor = floorOf([mark('river', [{ x: 0.5, y: 7 }, { x: 12, y: 7 }]), mark('water', box(14, 9, 17, 12)), mark('stream', across)], 'forest');
    expect(floor.water).toHaveLength(1);
    const [river, stream] = floor.rivers!;
    expect(river!.widths.every((width) => width === 2)).toBe(true);
    expect(river!.points[0]!.x).toBeCloseTo(-4.5);
    expect(river!.points[river!.points.length - 1]).toEqual({ x: 12, y: 7 });
    expect(stream!.widths[0]).toBeCloseTo(0.6);
    const bent = floorOf([mark('river', [{ x: 6, y: 5 }, { x: 12, y: 5 }, { x: 12, y: 11 }])], 'forest').rivers![0]!;
    expect(riverBars(bent)).toEqual([]);
    expect(riverBars({ ...bent, drawn: undefined }).length).toBeGreaterThan(0);
    // The river's end in the glade and both of the stream's
    expect(floor.lakes).toHaveLength(3);
    expect(keys(floor.waterCells)).toContain('8,6');
    expect(keys(floor.waterCells)).toContain('15,10');
    expect(keys(floor.waterCells)).not.toContain('8,9');
    expect(floorOf([mark('river', across)], 'cavern').rivers).toBeUndefined();
  });
});
