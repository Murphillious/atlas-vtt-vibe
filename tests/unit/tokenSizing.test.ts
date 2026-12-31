import { describe, expect, it } from 'vitest';
import { getTokenRingOuterDiameter } from '../../src/app/pixi/token-renderer/tokenRingMetrics';
import { computeTokenPixelSize, computeTokenStrokeWidth, RESIZE_HANDLE_SIZE, resizedTokenSize, tokenDiameterInCells, tokenHandlePlace, tokenSizeFromCreatureSize } from '../../src/app/pixi/token-renderer/tokenSizing';
import { TOKEN_SIZE_OPTIONS } from '../../src/app/pixi/token-renderer/tokenSizeOptions';

describe('token size options', () => {
  it('names the footprint each stored multiplier renders', () => {
    for (const option of TOKEN_SIZE_OPTIONS) {
      const cells = tokenDiameterInCells(option.size);
      expect(option.label).toContain(`${cells}×${cells}`);
    }
  });

  it('maps creature size words to stored multipliers and ignores unknown values', () => {
    expect(tokenSizeFromCreatureSize('Large')).toBe(1.5);
    expect(tokenSizeFromCreatureSize(' huge or larger ')).toBe(2);
    expect(tokenSizeFromCreatureSize('Tiny')).toBe(0.75);
    expect(tokenSizeFromCreatureSize(' Small humanoid ')).toBe(0.875);
    expect(tokenSizeFromCreatureSize('Colossal')).toBeUndefined();
    expect(tokenSizeFromCreatureSize(undefined)).toBeUndefined();
  });

  it.each([35, 70, 140])('fills its cells to their edge with its ring, at every size, on a %s px grid', (gridSize) => {
    for (const { size } of [...TOKEN_SIZE_OPTIONS, { size: 5 }]) {
      const ring = getTokenRingOuterDiameter(computeTokenPixelSize(gridSize, size), computeTokenStrokeWidth(gridSize));
      expect(ring).toBe(gridSize * tokenDiameterInCells(size));
    }
  });

  it('lets handles shrink through Small to Tiny, grow back, and retain the existing upper limit', () => {
    expect(resizedTokenSize(1, -1)).toBe(0.875);
    expect(resizedTokenSize(1, -2)).toBe(0.75);
    expect(resizedTokenSize(0.75, 1)).toBe(0.875);
    expect(resizedTokenSize(0.875, 1)).toBe(1);
    expect(resizedTokenSize(0.75, 3)).toBe(1.5);
    expect(resizedTokenSize(1.5, 1)).toBe(2);
    expect(resizedTokenSize(1, -100)).toBe(0.75);
    expect(resizedTokenSize(1, 100)).toBe(5);
    expect(resizedTokenSize(0.875, 0)).toBe(0.875);
  });
});

describe('the handles of a token as large as a ship', () => {
  it('stay a handle\'s size on screen, so a ship\'s handles do not cover its deck', () => {
    const ship = computeTokenPixelSize(70, 16);
    for (const zoom of [0.25, 1, 2]) {
      const { scale, radius } = tokenHandlePlace(ship, ship / 2, zoom, 0);
      expect(scale * RESIZE_HANDLE_SIZE * zoom).toBeLessThanOrEqual(38);
      expect(scale * RESIZE_HANDLE_SIZE * zoom).toBeGreaterThanOrEqual(24);
      expect(radius).toBeGreaterThanOrEqual(ship / 2);
    }
  });
});
