import { bridgePoint, deckOf } from '../../forest/riverShape';
import type { DungeonDrawnBridge } from '../../model';
import { castShadow, type Hand } from '../art/hand';
import { polyPath } from '../art/paths';
import { drawRiverBridges } from '../forest/riverBridges';
import { pointsBounds, type Vec } from '../geometry';

/**
 * Bridges drawn by hand, at whatever angle: of planks as a Forest's road bridges are, or of stone,
 * a paved deck between two parapet walls that end in piers, the walls' shadows on the deck and the
 * bridge's on what lies below.
 */

/** A stone bridge's parapet and its piers' side, how far apart the parapet's stones and the deck's courses are jointed, in cells. */
const PARAPET = 0.24;
const PIER = 0.42;
const COPING = 0.7;
const COURSE = 0.5;

export function drawDrawnBridges(hand: Hand): void {
  const bridges = hand.scene.env.dungeon.floor.bridges ?? [];
  drawRiverBridges(hand, bridges.filter((bridge) => bridge.of === 'wood'));
  for (const bridge of bridges) if (bridge.of === 'stone') stoneDeck(hand, bridge);
}

function stoneDeck(hand: Hand, bridge: DungeonDrawnBridge): void {
  const { length } = bridge;
  const half = bridge.breadth / 2;
  const inner = half - PARAPET;
  const point = (u: number, v: number): Vec => bridgePoint(bridge, u, v);
  const deck = deckOf(bridge);
  castShadow(hand, polyPath(deck), 0.6, pointsBounds(deck), 0.75);
  hand.surface(polyPath(deck), 'dressed');
  // The deck's paving: courses across it, each broken by joints that miss the next course's
  const paving: Vec[][] = [];
  const slabs = Math.max(1, Math.round((inner * 2) / 0.8));
  for (let k = 1, u = COURSE; u < length - COURSE / 2; k++, u += COURSE) {
    paving.push([point(u, -inner), point(u, inner)]);
    for (let j = 0; j < slabs; j++) {
      const v = -inner + ((j + (k % 2 === 0 ? 0.5 : 1)) * inner * 2) / slabs;
      if (v < inner - 0.05) paving.push([point(u - COURSE, v), point(u, v)]);
    }
  }
  hand.line(paving, 'fine');
  for (const side of [-1, 1]) {
    const wall = [point(0, side * half), point(length, side * half), point(length, side * inner), point(0, side * inner)];
    castShadow(hand, polyPath(wall), 0.22, pointsBounds(wall), 0.7, polyPath(deck));
    hand.surface(polyPath(wall), 'stone');
    hand.line(Array.from({ length: Math.max(0, Math.ceil(length / COPING) - 1) }, (_, k) => [point((k + 1) * COPING, side * half), point((k + 1) * COPING, side * inner)]), 'fine');
    hand.edges(wall, true);
    for (const u of [0, length]) {
      const [a, b] = [u - PIER / 2, u + PIER / 2];
      const [out, into] = [side * (half + (PIER - PARAPET) / 2), side * (inner - (PIER - PARAPET) / 2)];
      const pier = [point(a, out), point(b, out), point(b, into), point(a, into)];
      castShadow(hand, polyPath(pier), 0.3, pointsBounds(pier), 0.7);
      hand.surface(polyPath(pier), 'stone');
      hand.edges(pier, true);
    }
  }
  hand.line([[point(0, -inner), point(0, inner)], [point(length, -inner), point(length, inner)]], 'outline');
}
