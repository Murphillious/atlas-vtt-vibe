import { describe, expect, it } from 'vitest';
import { TokenPile } from '../../src/app/pixi/token-renderer/TokenPile';
import { inTurnedBox, turnedBoxReach } from '../../src/app/pixi/token-renderer/tokenHit';
import { pilePlaces, raiseTokens } from '../../src/app/stores/tokenStacking';
import type { TokenEntity } from '../../src/app/types';

function token(id: string, layer?: number, floor?: true): TokenEntity {
  return { id, kind: 'token', imagePath: `${id}.png`, x: 0, y: 0, ...(layer !== undefined && { layer }), ...(floor && { floor }) };
}

function record(...tokens: TokenEntity[]): Record<string, TokenEntity> {
  return Object.fromEntries(tokens.map((entry) => [entry.id, entry]));
}

/** The tokens' ids as the map draws them, bottom first. */
function drawn(tokens: Record<string, TokenEntity>): string[] {
  const places = pilePlaces(tokens);
  return Object.keys(tokens).sort((a, b) => places.get(a)! - places.get(b)!);
}

describe('a token on the floor', () => {
  it('lies under every token that is not, whatever its layer', () => {
    expect(drawn(record(token('sailor', 1), token('ship', 9, true), token('mate', 2)))).toEqual(['ship', 'sailor', 'mate']);
  });

  it('stays under its crew when it is pressed or put down, which raises it', () => {
    const tokens = record(token('ship', 0, true), token('sailor', 1), token('mate', 2));
    raiseTokens(tokens, ['ship']);
    expect(tokens.ship!.layer).toBeGreaterThan(tokens.mate!.layer!);
    expect(drawn(tokens)).toEqual(['ship', 'sailor', 'mate']);
  });

  it('is ordered among floor tokens by layer, so the boat put down last lies over the ship', () => {
    const tokens = record(token('boat', 0, true), token('ship', 1, true), token('sailor', 2));
    raiseTokens(tokens, ['boat']);
    expect(drawn(tokens)).toEqual(['ship', 'boat', 'sailor']);
  });

  it('is not lifted over the others while it is dragged, and the others still are', () => {
    const pile = new TokenPile();
    pile.update(record(token('ship', 0, true), token('sailor', 1)));
    pile.lift(['ship']);
    expect(pile.placeOf('ship')).toBeLessThan(pile.placeOf('sailor'));
    pile.lift(['sailor']);
    expect(pile.placeOf('sailor')).toBeGreaterThan(1_000_000);
  });

  it('takes its place again in the renderer\'s pile when it goes to the floor or leaves it', () => {
    const pile = new TokenPile();
    expect(pile.update(record(token('ship', 5), token('sailor', 1)))).toBe(true);
    expect(pile.placeOf('ship')).toBeGreaterThan(pile.placeOf('sailor'));
    expect(pile.update(record(token('ship', 5, true), token('sailor', 1)))).toBe(true);
    expect(pile.placeOf('ship')).toBeLessThan(pile.placeOf('sailor'));
    expect(pile.update(record(token('ship', 5, true), token('sailor', 1)))).toBe(false);
  });
});

describe('the box a floor token is pressed in', () => {
  const centre = { x: 100, y: 100 };

  it('holds a point over a long hull and not one beside it', () => {
    expect(inTurnedBox(centre, 300, 60, 0, 240, 110)).toBe(true);
    expect(inTurnedBox(centre, 300, 60, 0, 100, 140)).toBe(false);
  });

  it('turns with the art: after a quarter turn the hull runs down the map', () => {
    const quarter = Math.PI / 2;
    expect(inTurnedBox(centre, 300, 60, quarter, 110, 240)).toBe(true);
    expect(inTurnedBox(centre, 300, 60, quarter, 240, 110)).toBe(false);
  });
});

describe('where a floor token\'s handles stand', () => {
  const [LONG, WIDE] = [2100, 700];
  const QUARTER = Math.PI / 2;

  it('reaches the hull\'s side above a ship lying east to west, and its ends beside it', () => {
    expect(turnedBoxReach(LONG, WIDE, 0, -QUARTER)).toBeCloseTo(WIDE / 2);
    expect(turnedBoxReach(LONG, WIDE, 0, 0)).toBeCloseTo(LONG / 2);
    expect(turnedBoxReach(LONG, WIDE, 0, Math.PI)).toBeCloseTo(LONG / 2);
  });

  it('reaches the bow above a ship turned a quarter, and its sides beside it', () => {
    expect(turnedBoxReach(LONG, WIDE, QUARTER, -QUARTER)).toBeCloseTo(LONG / 2);
    expect(turnedBoxReach(LONG, WIDE, QUARTER, 0)).toBeCloseTo(WIDE / 2);
  });

  it('reaches the art\'s edge at any turn, never past its corner', () => {
    const corner = Math.hypot(LONG, WIDE) / 2;
    for (let turn = 0; turn < 2 * Math.PI; turn += Math.PI / 12) {
      const reach = turnedBoxReach(LONG, WIDE, turn, -QUARTER);
      expect(reach).toBeGreaterThanOrEqual(WIDE / 2 - 1e-6);
      expect(reach).toBeLessThanOrEqual(corner + 1e-6);
    }
  });
});
