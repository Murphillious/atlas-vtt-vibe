// @vitest-environment jsdom
/** What other plugins draw on a token (`AtlasApi.tokens.addLook`), on its portrait away from the map. */
import React from 'react';
import { act, cleanup, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { tokenLooks } from '../../src/app/api/extensionPoints';
import { portraitCompanionLooks } from '../../src/app/pixi/token-renderer/companionLooks';
import { companionLookOf, installCompanionLooks, useCompanionLook, type CompanionLook } from '../../src/app/tokenLooks/companionLook';
import { TokenLookPortrait } from '../../src/app/packages/components/shared/TokenLookPortrait';
import { TokenPortrait } from '../../src/app/packages/components/shared/TokenPortrait';
import { createTokenPortrait } from '../../src/app/packages/components/shared/tokenPortraitElement';
import { portraitLookOf } from '../../src/app/tokenLooks/portraitLook';

// Atlas installs its plugin API's looks when it registers the API (`registerAtlasApi`)
let uninstall = (): void => undefined;
beforeEach(() => {
  uninstall = installCompanionLooks(portraitCompanionLooks);
});
afterEach(() => {
  cleanup();
  tokenLooks.clear();
  uninstall();
});

const companion: CompanionLook = {
  under: [{ image: 'backdrop.png', span: 1, of: 'art' }],
  over: [{ image: 'frame.png', span: 1.2, tint: true }, { image: 'crest.png', span: 0.5 }],
  hideRing: true,
  artShare: 0.5,
};
/** A token that wears Atlas' own ring, in red. */
const PALADIN = { imagePath: 'paladin.webp', showRing: true, ringColor: '#aa0000' };

function expectLook(portrait: HTMLElement, form: 'react' | 'dom'): void {
  // The plugin draws the ring: Atlas' is unseen (kept in the React tree, which a device's statblock is drawn from
  // without the plugin's pictures; left out of the DOM form), and the art fills the share of it the plugin named.
  const ring = portrait.querySelector<HTMLElement>(':scope > .atlas-token-ring');
  if (form === 'react') expect(ring!.style.display).toBe('none');
  else expect(ring).toBeNull();
  const art = portrait.querySelector<HTMLElement>(':scope > .atlas-token-image-wrapper')!;
  expect(art.style.inset).toBe('25%');
  // Under the art, then the art, and last what lies over everything.
  const parts = [...portrait.children];
  const under = portrait.querySelector<HTMLElement>(':scope > .atlas-token-look--under')!;
  const over = portrait.querySelector<HTMLElement>(':scope > .atlas-token-look--over')!;
  expect(parts.indexOf(under)).toBeLessThan(parts.indexOf(art));
  expect(parts.at(-1)).toBe(over);
  // A picture sized by the art is as wide as the art's share of the portrait; one sized by the ring, as its span.
  expect(under.querySelector<HTMLElement>('.atlas-token-look__layer')!.style.width).toBe('50%');
  const [frame, crest] = [...over.querySelectorAll<HTMLElement>('.atlas-token-look__layer')];
  expect(frame!.style.width).toBe('120%');
  expect(crest!.style.width).toBe('50%');
  // A tinted picture takes the token's ring colour.
  expect(frame!.classList.contains('atlas-token-look__layer--tinted')).toBe(true);
  expect(frame!.style.getPropertyValue('--atlas-token-ring-color')).toBe('#aa0000');
  expect(crest!.classList.contains('atlas-token-look__layer--tinted')).toBe(false);
}

it('draws a plugin\'s look on a portrait as the map draws it on the token, in both forms of the portrait', () => {
  const look = portraitLookOf(PALADIN);
  const view = render(<TokenPortrait src="paladin.webp" alt="" look={look} companion={companion} />);
  expectLook(view.container.querySelector<HTMLElement>('.atlas-token-portrait')!, 'react');
  expectLook(createTokenPortrait(document.body.createDiv(), { src: 'paladin.webp', alt: '', look, companion }), 'dom');

  // Without one the portrait is Atlas' own.
  view.rerender(<TokenPortrait src="paladin.webp" alt="" look={look} />);
  expect(view.container.querySelector<HTMLElement>('.atlas-token-ring')!.style.display).toBe('');
  expect(view.container.querySelector('.atlas-token-look')).toBeNull();
  expect(view.container.querySelector<HTMLElement>('.atlas-token-image-wrapper')!.style.inset).toBe('');
});

it('asks the plugins with what a portrait knows of its token, and again when their answers change', () => {
  expect(companionLookOf({ imagePath: 'art/paladin.webp' })).toBeUndefined();
  const asked: unknown[] = [];
  let hideRing = true;
  tokenLooks.add((token) => {
    asked.push(token);
    return token.imagePath === 'art/paladin.webp' ? { layers: [{ image: 'frame.png', span: 1 }], hideRing } : null;
  });
  const { result } = renderHook(() => useCompanionLook({ id: 't1', imagePath: 'art/paladin.webp', ringColor: '#aa0000', showRing: true }));
  expect(asked.at(-1)).toEqual({ id: 't1', imagePath: 'art/paladin.webp', ringColor: '#aa0000', showRing: true });
  expect(result.current).toMatchObject({ over: [{ image: 'frame.png', span: 1 }], hideRing: true });
  // A token the plugin leaves alone has no look, and a portrait of no token asks nothing.
  expect(companionLookOf({ imagePath: 'art/goblin.webp' })).toBeUndefined();
  expect(renderHook(() => useCompanionLook(null)).result.current).toBeUndefined();

  hideRing = false;
  act(() => tokenLooks.changed());
  expect(result.current).toMatchObject({ hideRing: false });
});

it('dresses every portrait of a token that goes by its look (a roll, a statblock, a list) with what the plugins draw on it', () => {
  const asked: unknown[] = [];
  tokenLooks.add((token) => {
    asked.push(token);
    return { layers: [{ image: 'frame.png', span: 1.1 }], hideRing: true };
  });
  const view = render(<TokenLookPortrait src="app://paladin.webp" alt="" token={{ id: 't1', ...PALADIN }} />);
  expect(asked.at(-1)).toEqual({ id: 't1', imagePath: 'paladin.webp', ringColor: '#aa0000', showRing: true });
  const portrait = view.container.querySelector<HTMLElement>('.atlas-token-portrait')!;
  expect(portrait.querySelector<HTMLElement>('.atlas-token-look--over .atlas-token-look__layer')!.style.width).toBe('110.00000000000001%');
  expect(portrait.querySelector<HTMLElement>(':scope > .atlas-token-ring')!.style.display).toBe('none');

  act(() => tokenLooks.clear());
  expect(portrait.querySelector('.atlas-token-look')).toBeNull();
});
