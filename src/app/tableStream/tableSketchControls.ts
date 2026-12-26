import { SKETCH_BRUSHES, SKETCH_BRUSH_INKS, SKETCH_INKS, SKETCH_KINDS, SKETCH_PENS, SKETCH_SHEETS, SKETCH_SIZES, SKETCH_TOOLS, type SketchBrush, type SketchKind, type SketchPen, type SketchTool } from '../battlemapSketch/sketchInks';

/** The page speaks English, as the rest of it does: it runs in a browser that has none of Atlas, its languages included. */
const KIND_NAMES: Readonly<Record<SketchKind, string>> = { cave: 'Cave', building: 'Building' };
const TOOL_NAMES: Readonly<Record<SketchTool, string>> = { free: 'Freehand', line: 'Line', square: 'Square', eraser: 'Eraser' };
const PEN_NAMES: Readonly<Record<SketchPen, string>> = { wall: 'Walls', rock: 'Rocks', brush: 'Brushes', opening: 'Opening', door: 'Door' };
const BRUSH_NAMES: Readonly<Record<SketchBrush, string>> = { foliage: 'Foliage', water: 'Water', pillar: 'Pillar', statue: 'Statue', fountain: 'Fountain', well: 'Well', campfire: 'Fire pit', stalagmites: 'Stalagmites', crystals: 'Crystals', mushrooms: 'Mushrooms' };

/** How long Discard waits for its second tap, which alone throws the sketch away. */
const DISCARD_ARMED_MS = 3000;

/** The sketch's buttons as the page holds them: each names what it asks for in `data-sketch`, as `do` or `do:value`. */
export function sketchControlsHtml(): string {
  const kinds = SKETCH_KINDS.map((kind) => `<button type="button" data-sketch="kind:${kind}" aria-pressed="false">${KIND_NAMES[kind]}</button>`);
  const sizes = SKETCH_SIZES.map((size) => `<button type="button" data-sketch="size:${size}" aria-pressed="false">${SKETCH_SHEETS[size].columns} × ${SKETCH_SHEETS[size].rows}</button>`);
  const tools = SKETCH_TOOLS.map((tool) => `<button type="button" data-sketch="tool:${tool}" aria-pressed="false">${TOOL_NAMES[tool]}</button>`);
  const pens = SKETCH_PENS.map((pen) => `<button type="button" data-sketch="pen:${pen}" aria-pressed="false"><i style="background: ${SKETCH_INKS[pen]}"></i>${PEN_NAMES[pen]}</button>`);
  const brushes = SKETCH_BRUSHES.map((brush) => `<button type="button" data-sketch="brush:${brush}" aria-pressed="false"><i style="background: ${SKETCH_BRUSH_INKS[brush]}"></i>${BRUSH_NAMES[brush]}</button>`);
  // The brushes stand over the rest, only while the brush pen is in hand.
  const picks = `<div class="row brushes" hidden>${brushes.join('')}</div>`;
  // Two rows: what the sheet is and how a press draws, then the inks and the sketch's own buttons. The map's two buttons stand in the second
  const top = `<div class="row top">${kinds.join('')}<hr>${sizes.join('')}<hr>${tools.join('')}</div>`;
  const bottom = `<div class="row">${pens.join('')}<hr><button type="button" data-sketch="undo">Undo</button><button type="button" data-sketch="cancel" data-armed-ms="${DISCARD_ARMED_MS}">Discard</button><button type="button" data-sketch="done" class="go">Make map</button><button type="button" data-sketch="back" hidden>Back to sketch</button><button type="button" data-sketch="keep" class="go" hidden>Keep map</button></div>`;
  return `<div id="sketch" hidden>${picks}${top}${bottom}</div>`;
}

/** Over the glass at the bottom's middle; the players' pencil, whose ink a sketch does not draw in, is gone while they show. */
export const SKETCH_CONTROLS_CSS = `
  #sketch { position: fixed; z-index: 2; left: 50%; bottom: 16px; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 8px; border-radius: 16px; border: 1px solid rgba(255, 255, 255, 0.2); background: #1e1e1e; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.5); }
  #sketch[hidden], #sketch [hidden], #sketch:not([hidden]) + #pencil { display: none; }
  #sketch .row { display: flex; align-items: center; gap: 8px; }
  #sketch .brushes { flex-wrap: wrap; justify-content: center; }
  #sketch hr { width: 1px; height: 28px; margin: 0 4px; border: 0; background: rgba(255, 255, 255, 0.2); }
  #sketch button { display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 16px; border-radius: 8px; border: 1px solid rgba(255, 255, 255, 0.35); background: transparent; color: #ddd; font: 600 16px system-ui, sans-serif; touch-action: manipulation; }
  #sketch button i { width: 16px; height: 16px; border-radius: 50%; border: 1px solid rgba(255, 255, 255, 0.5); }
  #sketch button[aria-pressed="true"], #sketch button.go { background: #6c4fd3; color: #fff; border-color: transparent; }
  #sketch button.armed { background: #b3261e; color: #fff; border-color: transparent; }
  #sketch button:disabled { opacity: 0.5; }
`;

/**
 * The battlemap sketch's buttons on the table's page: tells Atlas what was tapped (`tell`) and
 * returns what draws them as Atlas says the sketch stands. While the map made of the sketch is
 * shown, only two stand: back to the sketch, and keep the map. Discard asks for a second tap, since a
 * hand that rests on the glass taps what lies under it.
 *
 * Self-contained: `tablePageHtml` writes this function's own text into the page, so it names
 * nothing outside itself but what it is handed and the browser.
 */
export function tableSketchControls(tell: (note: object) => void): (note: { on?: boolean; kind?: string; size?: string; pen?: string; brush?: string; tool?: string; busy?: boolean; preview?: boolean }) => void {
  const bar = document.querySelector<HTMLElement>('#sketch');
  const buttons = bar ? [...bar.querySelectorAll<HTMLButtonElement>('button')] : [];
  const rules = bar ? [...bar.querySelectorAll<HTMLElement>('hr, .top')] : [];
  const picks = bar?.querySelector<HTMLElement>('.brushes');
  const asked = (button: HTMLElement): string[] => (button.dataset.sketch ?? '').split(':');
  const disarm = (button: HTMLElement): void => {
    button.classList.remove('armed');
    button.textContent = 'Discard';
  };
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const [act, value] = asked(button);
      if (act === 'cancel' && !button.classList.contains('armed')) {
        button.classList.add('armed');
        button.textContent = 'Tap again to discard';
        window.setTimeout(() => disarm(button), Number(button.dataset.armedMs));
        return;
      }
      tell(value === undefined ? { t: 'sketch', do: act } : { t: 'sketch', do: act, value });
    });
  }
  return (note) => {
    if (!bar) return;
    bar.hidden = note.on !== true;
    for (const rule of rules) rule.hidden = note.preview === true;
    if (picks) picks.hidden = note.preview === true || note.pen !== 'brush';
    for (const button of buttons) {
      const [act, value] = asked(button);
      button.hidden = (act === 'back' || act === 'keep') !== (note.preview === true);
      if (act === 'kind') button.setAttribute('aria-pressed', String(value === note.kind));
      else if (act === 'size') button.setAttribute('aria-pressed', String(value === note.size));
      else if (act === 'pen') button.setAttribute('aria-pressed', String(value === note.pen && note.tool !== 'eraser'));
      else if (act === 'brush') button.setAttribute('aria-pressed', String(value === note.brush && note.pen === 'brush' && note.tool !== 'eraser'));
      else if (act === 'tool') button.setAttribute('aria-pressed', String(value === note.tool));
      else if (act === 'done') button.textContent = note.busy === true ? 'Making the map' : 'Make map';
      else if (act === 'cancel' && note.on !== true) disarm(button);
      button.disabled = note.busy === true;
    }
  };
}
