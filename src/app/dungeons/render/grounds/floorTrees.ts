import type { Hand } from '../art/hand';
import { crownOf } from './crowns';
import type { GroundsPaint } from './paint';

/** A floor's own trees and bushes (`DungeonFloor.trees`), over all that stands: each the crown a garden's tree has. `makePaint` is called only where there are any. */
export function drawFloorTrees(hand: Hand, makePaint: () => GroundsPaint): void {
  const trees = hand.scene.env.dungeon.floor.trees;
  if (!trees?.length) return;
  const paint = makePaint();
  for (const tree of trees) paint.crown(crownOf({ x: tree.x, y: tree.y }, tree.radius));
}
