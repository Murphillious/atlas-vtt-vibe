// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sketchControlsHtml, tableSketchControls } from '../../../src/app/tableStream/tableSketchControls';

const button = (asked: string): HTMLButtonElement => {
  const found = document.querySelector<HTMLButtonElement>(`[data-sketch="${asked}"]`);
  if (!found) throw new Error(`no button asks for ${asked}`);
  return found;
};

describe('the battlemap sketch\'s buttons on the table\'s page', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = sketchControlsHtml();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('show only while a sketch is drawn, with its room type and pen pressed', () => {
    const draw = tableSketchControls(() => undefined);
    const bar = document.querySelector<HTMLElement>('#sketch');
    expect(bar?.hidden).toBe(true);
    draw({ on: true, kind: 'fortress', size: 'large', pen: 'rock', tool: 'square', busy: false });
    expect(bar?.hidden).toBe(false);
    expect(button('kind:fortress').getAttribute('aria-pressed')).toBe('true');
    expect(button('kind:cavern').getAttribute('aria-pressed')).toBe('false');
    expect(['size:small', 'size:medium', 'size:large'].map((asked) => button(asked).getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true']);
    expect(button('pen:rock').getAttribute('aria-pressed')).toBe('true');
    expect(['tool:free', 'tool:square'].map((asked) => button(asked).getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    expect(document.querySelector<HTMLElement>('#sketch .brushes')!.hidden).toBe(true);
    draw({ on: true, kind: 'fortress', size: 'large', pen: 'brush', brush: 'water', tool: 'free', busy: false });
    expect(document.querySelector<HTMLElement>('#sketch .brushes')!.hidden).toBe(false);
    expect([button('pen:brush'), button('brush:water'), button('brush:foliage')].map((each) => each.getAttribute('aria-pressed'))).toEqual(['true', 'true', 'false']);
    draw({ on: true, kind: 'fortress', size: 'large', pen: 'rock', tool: 'eraser', busy: false });
    expect([button('tool:eraser').getAttribute('aria-pressed'), button('pen:rock').getAttribute('aria-pressed')]).toEqual(['true', 'false']);
    expect(button('pen:wall').getAttribute('aria-pressed')).toBe('false');
    draw({ on: false });
    expect(bar?.hidden).toBe(true);
  });

  it('tell Atlas what was tapped', () => {
    const told: object[] = [];
    tableSketchControls((note) => told.push(note));
    button('kind:fortress').click();
    button('size:small').click();
    button('pen:door').click();
    button('undo').click();
    button('done').click();
    expect(told).toEqual([{ t: 'sketch', do: 'kind', value: 'fortress' }, { t: 'sketch', do: 'size', value: 'small' }, { t: 'sketch', do: 'pen', value: 'door' }, { t: 'sketch', do: 'undo' }, { t: 'sketch', do: 'done' }]);
  });

  it('discard only on a second tap that comes soon', () => {
    const told: object[] = [];
    tableSketchControls((note) => told.push(note));
    button('cancel').click();
    expect(told).toEqual([]);
    vi.advanceTimersByTime(5000);
    button('cancel').click();
    expect(told).toEqual([]);
    button('cancel').click();
    expect(told).toEqual([{ t: 'sketch', do: 'cancel' }]);
  });

  it('ask only to go back or to keep while the map of the sketch is shown', () => {
    const told: object[] = [];
    const draw = tableSketchControls((note) => told.push(note));
    draw({ on: true, kind: 'cavern', pen: 'wall', busy: false, preview: false });
    expect(button('back').hidden).toBe(true);
    expect(button('done').hidden).toBe(false);
    draw({ on: true, kind: 'cavern', pen: 'wall', busy: false, preview: true });
    expect(['back', 'keep'].map((asked) => button(asked).hidden)).toEqual([false, false]);
    expect(['kind:cavern', 'size:large', 'tool:line', 'pen:wall', 'undo', 'cancel', 'done'].map((asked) => button(asked).hidden)).toEqual([true, true, true, true, true, true, true]);
    button('back').click();
    button('keep').click();
    expect(told).toEqual([{ t: 'sketch', do: 'back' }, { t: 'sketch', do: 'keep' }]);
  });

  it('take no tap while the map is being made', () => {
    const draw = tableSketchControls(() => undefined);
    draw({ on: true, kind: 'cavern', pen: 'wall', busy: true });
    expect(button('done').disabled).toBe(true);
    expect(button('undo').disabled).toBe(true);
  });
});

describe('the themes, the styles and the display on the table page', () => {
  it('open one list at a time on a tap, name what is picked, and name the sizes as the display has them', () => {
    document.body.innerHTML = sketchControlsHtml();
    const told: object[] = [];
    const draw = tableSketchControls((note) => told.push(note));
    const button = (asked: string): HTMLButtonElement => document.querySelector<HTMLButtonElement>(`[data-sketch="${asked}"]`)!;
    const list = (which: string): HTMLElement => document.querySelector<HTMLElement>(`#sketch [data-list="${which}"]`)!;
    draw({ on: true, kind: 'mansion', look: 'print', size: 'large', display: '55', pen: 'wall', tool: 'free', busy: false });
    expect([list('kind').hidden, list('look').hidden, button('open:kind').textContent, button('open:look').textContent]).toEqual([true, true, 'Theme: Haunted Mansion', 'Style: Ink']);
    expect([button('size:large').textContent, button('display:55').getAttribute('aria-pressed'), button('look:print').getAttribute('aria-pressed')]).toEqual(['48 × 27', 'true', 'true']);
    button('open:kind').click();
    expect([list('kind').hidden, list('look').hidden]).toEqual([false, true]);
    button('open:look').click();
    expect([list('kind').hidden, list('look').hidden]).toEqual([true, false]);
    button('look:crayon').click();
    expect(list('look').hidden).toBe(true);
    button('open:kind').click();
    button('kind:forest').click();
    button('display:46').click();
    expect(list('kind').hidden).toBe(true);
    expect(told).toEqual([{ t: 'sketch', do: 'look', value: 'crayon' }, { t: 'sketch', do: 'kind', value: 'forest' }, { t: 'sketch', do: 'display', value: '46' }]);
    draw({ on: true, kind: 'forest', look: 'crayon', size: 'large', display: '46', pen: 'wall', tool: 'free', busy: false });
    expect([button('open:kind').textContent, button('open:look').textContent, button('size:large').textContent, button('size:medium').textContent]).toEqual(['Theme: Forest', 'Style: Crayon', '40 × 22.5', '32 × 18']);
  });
});
