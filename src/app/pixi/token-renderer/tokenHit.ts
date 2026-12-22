import { Sprite, type Container } from 'pixi.js';
import type { TokenEntity } from '../../types';
import { tokenBounds } from './tokenSizing';
import type { TokenGroupContainer } from './types';

/** Whether a point lies in a box of `width` by `height` around `centre`, turned by `rotation` radians. */
export function inTurnedBox(centre: { x: number; y: number }, width: number, height: number, rotation: number, x: number, y: number): boolean {
  const [dx, dy] = [x - centre.x, y - centre.y];
  const [cos, sin] = [Math.cos(rotation), Math.sin(rotation)];
  const along = dx * cos + dy * sin;
  const across = dy * cos - dx * sin;
  return Math.abs(along) <= width / 2 && Math.abs(across) <= height / 2;
}

/**
 * Whether a press at a world point is a press on the token. A token answers in the circle of its
 * size, which is its ring. A floor token (`floor`) answers only in the box of its art, turned as it
 * is: a long hull's circle covers the water far around it, where a press means the map.
 */
export function tokenHit(token: TokenEntity, group: TokenGroupContainer, gridSize: number, x: number, y: number): boolean {
  const { radius } = tokenBounds({ x: group.position.x, y: group.position.y, size: token.size }, gridSize);
  const [dx, dy] = [x - group.position.x, y - group.position.y];
  if (dx * dx + dy * dy > radius * radius) return false;
  if (!token.floor) return true;
  const art = group.getChildByLabel('tokenSprite');
  if (!(art instanceof Sprite)) return true;
  return inTurnedBox(group.position, art.width, art.height, art.rotation, x, y);
}

/** How far a box of `width` by `height`, turned by `rotation` radians, reaches from its middle in the direction `angle` (radians). */
export function turnedBoxReach(width: number, height: number, rotation: number, angle: number): number {
  const along = Math.abs(Math.cos(angle - rotation));
  const across = Math.abs(Math.sin(angle - rotation));
  return Math.min(along > 1e-9 ? width / 2 / along : Infinity, across > 1e-9 ? height / 2 / across : Infinity);
}

/**
 * How far from a token's middle a handle stands in the direction `angle` (radians): on the ring,
 * `ringRadius` away. A floor token's ring is the circle around a long hull, far out in the water, so
 * its handles stand on the edge of its art instead, turned as it is. `group` is the token's group.
 */
export function handleReach(token: TokenEntity, group: Container | null | undefined, ringRadius: number, angle: number): number {
  if (!token.floor) return ringRadius;
  const art = group?.getChildByLabel('tokenSprite');
  if (!(art instanceof Sprite)) return ringRadius;
  return Math.min(ringRadius, turnedBoxReach(art.width, art.height, art.rotation, angle));
}
