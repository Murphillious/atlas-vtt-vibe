// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { App } from 'obsidian';
import { DUNGEON_STYLES } from '../../../src/app/dungeons/styleCatalog';
import { SketchStylePicker } from '../../../src/app/packages/components/battlemap-sketch/SketchStylePicker';
import { styleName } from '../../../src/app/packages/components/dungeon-generator/StyleGallery';
import { stubLayout } from '../../mocks/jsdomLayout';

const asked = vi.fn();
vi.mock('../../../src/app/dungeons/worker/DungeonWorkerClient', () => ({
  DungeonWorkerClient: { forApp: () => ({ thumbnail: (job: unknown) => { asked(job); return new Promise(() => undefined); }, dropThumbnails: () => undefined }) },
}));

stubLayout({ width: 140, height: 93 });
const app = {} as App;

function shown(onChange = vi.fn(), disabled = false): ReturnType<typeof vi.fn> {
  render(<><span id="label">Style</span><SketchStylePicker app={app} value="print" onChange={onChange} labelledBy="label" disabled={disabled} /></>);
  return onChange;
}

beforeEach(() => {
  asked.mockClear();
  vi.stubGlobal('ResizeObserver', class { observe(): void {} unobserve(): void {} disconnect(): void {} });
});
afterEach(() => { cleanup(); });

describe('the sketch bar\'s style picker', () => {
  it('shows the chosen style\'s name and draws no card until it is opened', () => {
    shown();
    expect(screen.getByRole('button', { name: 'Style' }).textContent).toBe(styleName('print'));
    expect(screen.queryByRole('radio')).toBeNull();
    expect(asked).not.toHaveBeenCalled();
  });

  it('opens a card per style, each captioned with its name, the chosen one checked', () => {
    shown();
    fireEvent.click(screen.getByRole('button', { name: 'Style' }));
    const cards = screen.getAllByRole('radio');
    expect(cards.map((card) => card.textContent)).toEqual(DUNGEON_STYLES.map(({ id }) => styleName(id)));
    expect(cards.filter((card) => card.getAttribute('aria-checked') === 'true').map((card) => card.textContent)).toEqual([styleName('print')]);
    expect(asked).toHaveBeenCalled();
  });

  it('chooses the card pressed and closes', () => {
    const onChange = shown();
    fireEvent.click(screen.getByRole('button', { name: 'Style' }));
    const other = DUNGEON_STYLES.find(({ id }) => id !== 'print')!.id;
    fireEvent.click(screen.getByRole('radio', { name: styleName(other) }));
    expect(onChange).toHaveBeenCalledWith(other);
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('stays closed while a map is being made', () => {
    shown(vi.fn(), true);
    fireEvent.click(screen.getByRole('button', { name: 'Style' }));
    expect(screen.queryByRole('radio')).toBeNull();
  });
});
