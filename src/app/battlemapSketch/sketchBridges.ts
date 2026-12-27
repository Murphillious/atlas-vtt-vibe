import type { DungeonDrawnBridge } from '../dungeons/model';
import { closes } from './sketchBrushes';
import type { SketchBrush, SketchStroke } from './sketchInks';

/** What each bridge brush lays: what it is made of, and the least and most squares it is wide. */
const BRIDGES: Partial<Record<SketchBrush, { of: DungeonDrawnBridge['of']; least: number; most: number }>> = {
  footBridge: { of: 'wood', least: 1, most: 1 },
  woodBridge: { of: 'wood', least: 2, most: 2 },
  stoneBridge: { of: 'stone', least: 2, most: 4 },
};

/** The shortest mark that is a bridge, and the shortest bridge, in squares. */
const MIN_MARK = 0.5;
const MIN_SPAN = 1;

/**
 * The bridges of a sketch. A line lays one straight from where it began to its far end, at any
 * angle, whatever the hand did between, as narrow as its brush makes one. A rectangle lays one
 * along its longer side and, where the brush has a choice (a stone bridge), as wide as its shorter.
 */
export function sketchBridges(strokes: readonly SketchStroke[]): DungeonDrawnBridge[] {
  return strokes.flatMap((stroke): DungeonDrawnBridge[] => {
    const first = stroke.points[0];
    const laid = stroke.pen === 'brush' && stroke.brush ? BRIDGES[stroke.brush] : undefined;
    if (!laid || !first) return [];
    if (closes(stroke.points)) {
      const xs = stroke.points.map((p) => p.x);
      const ys = stroke.points.map((p) => p.y);
      const [w, h] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
      const breadth = Math.min(laid.most, Math.max(laid.least, Math.round(Math.min(w, h))));
      return [{ at: { x: Math.min(...xs) + w / 2, y: Math.min(...ys) + h / 2 }, along: w >= h ? { x: 1, y: 0 } : { x: 0, y: 1 }, length: Math.max(w, h, MIN_SPAN), breadth, of: laid.of }];
    }
    const far = stroke.points.reduce((best, p) => (Math.hypot(p.x - first.x, p.y - first.y) > Math.hypot(best.x - first.x, best.y - first.y) ? p : best), first);
    const span = Math.hypot(far.x - first.x, far.y - first.y);
    if (span < MIN_MARK) return [];
    return [{ at: { x: (first.x + far.x) / 2, y: (first.y + far.y) / 2 }, along: { x: (far.x - first.x) / span, y: (far.y - first.y) / span }, length: Math.max(span, MIN_SPAN), breadth: laid.least, of: laid.of }];
  });
}
