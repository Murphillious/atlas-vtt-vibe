// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sketchControlsHtml, tableSketchControls } from '../../../src/app/tableStream/tableSketchControls';
import { SKETCH_ICON_SHAPES } from '../../../src/app/tableStream/tableSketchIcons';

const button = (asked: string): HTMLButtonElement => {
  const found = document.querySelector<HTMLButtonElement>(`[data-sketch="${asked}"]`);
  if (!found) throw new Error(`no button asks for ${asked}`);
  return found;
};
const part = (selector: string): HTMLElement => {
  const found = document.querySelector<HTMLElement>(`#sketch ${selector}`);
  if (!found) throw new Error(`the tray has no ${selector}`);
  return found;
};
const pressed = (...asked: string[]): (string | null)[] => asked.map((each) => button(each).getAttribute('aria-pressed'));

describe('the battlemap sketch\'s tray on the table\'s page', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = sketchControlsHtml();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows only while a sketch is drawn, with the mark in hand, the way to draw and the squares\' size', () => {
    const draw = tableSketchControls(() => undefined);
    const bar = document.querySelector<HTMLElement>('#sketch');
    expect(bar?.hidden).toBe(true);
    draw({ on: true, grid: 1.25, pen: 'rock', brush: 'foliage', tool: 'square', busy: false });
    expect(bar?.hidden).toBe(false);
    expect(pressed('marks', 'tool:eraser', 'tool:free', 'tool:square', 'pen:rock', 'pen:wall')).toEqual(['true', 'false', 'false', 'true', 'true', 'false']);
    expect(part('output').textContent).toBe('1.25″');
    draw({ on: false });
    expect(bar?.hidden).toBe(true);
  });

  it('shows the mark in hand on the palette\'s opener: its icon and its ink', () => {
    const draw = tableSketchControls(() => undefined);
    draw({ on: true, pen: 'brush', brush: 'water', tool: 'free', busy: false });
    expect(pressed('brush:water', 'brush:foliage', 'pen:wall')).toEqual(['true', 'false', 'false']);
    expect(button('marks').querySelector('svg')?.innerHTML).toBe(button('brush:water').querySelector('svg')?.innerHTML);
    expect(button('marks').querySelector('i')?.style.background).toBe(button('brush:water').querySelector('i')?.style.background);
    draw({ on: true, pen: 'door', brush: 'water', tool: 'free', busy: false });
    expect(button('marks').querySelector('svg')?.innerHTML).toBe(button('pen:door').querySelector('svg')?.innerHTML);
    expect(pressed('brush:water', 'pen:door')).toEqual(['false', 'true']);
  });

  it('opens the palette on a tap of the mark in hand, and closes it once a mark is picked', () => {
    const told: object[] = [];
    const draw = tableSketchControls((note) => told.push(note));
    draw({ on: true, pen: 'wall', brush: 'foliage', tool: 'line', busy: false });
    expect(part('.marks').hidden).toBe(true);
    button('marks').click();
    expect([part('.marks').hidden, button('marks').getAttribute('aria-expanded')]).toEqual([false, 'true']);
    button('brush:statue').click();
    expect(part('.marks').hidden).toBe(true);
    button('marks').click();
    button('pen:door').click();
    expect(told).toEqual([{ t: 'sketch', do: 'brush', value: 'statue' }, { t: 'sketch', do: 'pen', value: 'door' }]);
  });

  it('keeps the way to draw while the eraser is in hand, and takes it up again with the mark', () => {
    const told: object[] = [];
    const draw = tableSketchControls((note) => told.push(note));
    draw({ on: true, pen: 'wall', brush: 'foliage', tool: 'line', busy: false });
    draw({ on: true, pen: 'wall', brush: 'foliage', tool: 'eraser', busy: false });
    expect(pressed('marks', 'tool:eraser', 'tool:line', 'tool:free')).toEqual(['false', 'true', 'true', 'false']);
    button('marks').click();
    expect(told).toEqual([{ t: 'sketch', do: 'tool', value: 'line' }]);
  });

  it('tells Atlas what was tapped', () => {
    const told: object[] = [];
    tableSketchControls((note) => told.push(note));
    for (const asked of ['tool:square', 'tool:eraser', 'grid:up', 'grid:down', 'undo', 'done']) button(asked).click();
    expect(told).toEqual([{ t: 'sketch', do: 'tool', value: 'square' }, { t: 'sketch', do: 'tool', value: 'eraser' }, { t: 'sketch', do: 'grid', value: 'up' }, { t: 'sketch', do: 'grid', value: 'down' }, { t: 'sketch', do: 'undo' }, { t: 'sketch', do: 'done' }]);
  });

  it('slides away on a tap and comes back on the one button left, telling Atlas nothing; a new sketch starts with it out', () => {
    const told: object[] = [];
    const draw = tableSketchControls((note) => told.push(note));
    draw({ on: true, pen: 'wall', brush: 'foliage', tool: 'free', busy: false });
    button('hide').click();
    expect(part('').classList.contains('away')).toBe(true);
    button('show').click();
    expect(part('').classList.contains('away')).toBe(false);
    button('hide').click();
    draw({ on: false });
    expect(part('').classList.contains('away')).toBe(false);
    expect(told).toEqual([]);
  });

  it('discards only on a second tap that comes soon', () => {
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

  it('shows Move as the tool in hand, gives the way to draw back from it, and offers the eraser\'s switch with the eraser alone', () => {
    const told: object[] = [];
    const draw = tableSketchControls((note) => told.push(note));
    draw({ on: true, pen: 'wall', brush: 'foliage', tool: 'circle', busy: false });
    expect(pressed('tool:circle', 'tool:move', 'marks')).toEqual(['true', 'false', 'true']);
    expect(button('whole').hidden).toBe(true);
    draw({ on: true, pen: 'wall', brush: 'foliage', tool: 'move', busy: false });
    expect(pressed('tool:circle', 'tool:move', 'marks')).toEqual(['true', 'true', 'false']);
    button('marks').click();
    expect(told).toEqual([{ t: 'sketch', do: 'tool', value: 'circle' }]);
    draw({ on: true, pen: 'wall', brush: 'foliage', tool: 'eraser', whole: true, busy: false });
    expect(button('whole').hidden).toBe(false);
    expect(pressed('whole')).toEqual(['false']);
    button('whole').click();
    expect(told[1]).toEqual({ t: 'sketch', do: 'whole' });
    draw({ on: true, pen: 'wall', brush: 'foliage', tool: 'eraser', whole: false, busy: false });
    expect(pressed('whole')).toEqual(['true']);
  });

  it('keeps the drawing tools while the map of the sketch is shown, with back and keep beside them and no discard or square size', () => {
    const told: object[] = [];
    const draw = tableSketchControls((note) => told.push(note));
    draw({ on: true, pen: 'wall', brush: 'foliage', tool: 'free', busy: false, preview: false, sheet: true });
    expect([part('[data-set="draw"]').hidden, part('[data-set="kept"]').hidden, button('cancel').hidden, button('done').getAttribute('aria-label')]).toEqual([false, true, false, 'Make map']);
    button('marks').click();
    draw({ on: true, pen: 'wall', brush: 'foliage', tool: 'free', busy: false, preview: true, sheet: true });
    expect([part('[data-set="draw"]').hidden, part('[data-set="kept"]').hidden, part('.marks').hidden]).toEqual([false, false, true]);
    expect([button('cancel').hidden, button('grid:up').hidden, button('grid:down').hidden, button('back').hidden]).toEqual([true, true, true, false]);
    expect(button('done').getAttribute('aria-label')).toBe('Draw the map anew');
    for (const asks of ['done', 'back', 'keep']) button(asks).click();
    expect(told).toEqual([{ t: 'sketch', do: 'done' }, { t: 'sketch', do: 'back' }, { t: 'sketch', do: 'keep' }]);
  });

  it('offers no way back to a sketch for a kept map taken up again', () => {
    const draw = tableSketchControls(() => undefined);
    draw({ on: true, pen: 'brush', brush: 'foliage', tool: 'free', busy: false, preview: true, sheet: false });
    expect([button('back').hidden, button('keep').hidden]).toEqual([true, false]);
  });

  it('asks to turn the steps round, and shows which way they lead', () => {
    const told: object[] = [];
    const draw = tableSketchControls((note) => told.push(note));
    draw({ on: true, pen: 'brush', brush: 'stoneSteps', tool: 'square', descend: false });
    expect(button('descend').getAttribute('aria-pressed')).toBe('false');
    button('descend').click();
    expect(told).toEqual([{ t: 'sketch', do: 'descend' }]);
    draw({ on: true, pen: 'brush', brush: 'stoneSteps', tool: 'square', descend: true });
    expect(button('descend').getAttribute('aria-pressed')).toBe('true');
  });

  it('asks to turn the steps across their mark, and offers the steps\' switches with the steps\' brushes only', () => {
    const told: object[] = [];
    const draw = tableSketchControls((note) => told.push(note));
    draw({ on: true, pen: 'brush', brush: 'woodSteps', tool: 'square', across: false });
    expect([button('turn').hidden, button('descend').hidden, button('turn').getAttribute('aria-pressed')]).toEqual([false, false, 'false']);
    button('turn').click();
    expect(told).toEqual([{ t: 'sketch', do: 'turn' }]);
    draw({ on: true, pen: 'brush', brush: 'woodSteps', tool: 'square', across: true });
    expect(button('turn').getAttribute('aria-pressed')).toBe('true');
    draw({ on: true, pen: 'brush', brush: 'foliage', tool: 'square', across: true });
    expect([button('turn').hidden, button('descend').hidden]).toEqual([true, true]);
    draw({ on: true, pen: 'wall', brush: 'woodSteps', tool: 'square' });
    expect(button('turn').hidden).toBe(true);
  });

  it('takes no tap but the one that slides it away while the map is being made', () => {
    const draw = tableSketchControls(() => undefined);
    draw({ on: true, pen: 'wall', brush: 'foliage', tool: 'free', busy: true });
    expect([button('done').disabled, button('undo').disabled, button('marks').disabled, button('hide').disabled]).toEqual([true, true, true, false]);
  });

  it('leaves the theme, the style and the display to the GM', () => {
    expect(document.querySelectorAll('[data-sketch^="kind"], [data-sketch^="look"], [data-sketch^="display"], [data-sketch^="size"]')).toHaveLength(0);
  });
});

describe('the tray\'s icons', () => {
  it('are the icon package\'s own shapes, which the GM\'s sketch bar shows', () => {
    for (const [name, shape] of Object.entries(SKETCH_ICON_SHAPES)) {
      const source = readFileSync(`node_modules/lucide-react/dist/esm/icons/${name}.mjs`, 'utf8');
      const drawn = [...shape.matchAll(/ (?:d|points)="([^"]+)"/g)].map((found) => found[1]);
      const packaged = [...source.matchAll(/(?:d|points): "([^"]+)"/g)].map((found) => found[1]);
      expect(drawn, name).toEqual(packaged);
    }
  });
});
