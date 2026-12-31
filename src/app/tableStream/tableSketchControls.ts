import { SKETCH_BRUSHES, SKETCH_BRUSH_INKS, SKETCH_INKS, type SketchBrush, type SketchPen, type SketchTool } from '../battlemapSketch/sketchInks';
import { sketchIcon, type SketchIconName } from './tableSketchIcons';

/** The pens that are a mark of their own: the brush pen is its brushes. */
const MARK_PENS = ['wall', 'rock', 'opening', 'door'] as const satisfies readonly SketchPen[];

/** The page speaks English, as the rest of it does: it runs in a browser that has none of Atlas, its languages included. */
const PEN_NAMES: Readonly<Record<(typeof MARK_PENS)[number], string>> = { wall: 'Walls', rock: 'Rocks', opening: 'Opening', door: 'Door' };
const BRUSH_NAMES: Readonly<Record<SketchBrush, string>> = { foliage: 'Foliage', water: 'Water', river: 'River', stream: 'Stream', road: 'Road', path: 'Footpath', footBridge: 'Foot bridge', woodBridge: 'Wood bridge', stoneBridge: 'Stone bridge', pillar: 'Pillar', statue: 'Statue', fountain: 'Fountain', well: 'Well', campfire: 'Fire pit', stalagmites: 'Stalagmites', crystals: 'Crystals', mushrooms: 'Mushrooms', dais: 'Raised ground', platform: 'Stone platform', island: 'Island', pit: 'Earthen pit', stonePit: 'Stone pit', darkPit: 'Dark pit', hole: 'Drop-off', stoneSteps: 'Stone steps', woodSteps: 'Wood steps', earthSteps: 'Earth steps' };
const TOOL_NAMES: Readonly<Record<SketchTool, string>> = { free: 'Draw by hand', line: 'Straight line', square: 'Square', circle: 'Circle', cells: 'Paint squares', move: 'Move a line or shape', eraser: 'Eraser' };

/** The icons the GM's sketch bar shows for the same things. */
const PEN_ICONS: Readonly<Record<(typeof MARK_PENS)[number], SketchIconName>> = { wall: 'brick-wall', rock: 'mountain', opening: 'door-open', door: 'door-closed' };
const BRUSH_ICONS: Readonly<Record<SketchBrush, SketchIconName>> = { foliage: 'trees', water: 'waves-horizontal', river: 'waves-vertical', stream: 'spline', road: 'route', path: 'footprints', footBridge: 'fence', woodBridge: 'bridge', stoneBridge: 'square-equal', pillar: 'cylinder', statue: 'landmark', fountain: 'droplets', well: 'circle-dot', campfire: 'flame', stalagmites: 'triangle', crystals: 'gem', mushrooms: 'sprout', dais: 'chevrons-up', platform: 'layers', island: 'tree-palm', pit: 'chevrons-down', stonePit: 'square-arrow-down', darkPit: 'circle-arrow-down', hole: 'circle-dashed', stoneSteps: 'chart-no-axes-column-increasing', woodSteps: 'logs', earthSteps: 'signal' };
const TOOL_ICONS: Readonly<Record<SketchTool, SketchIconName>> = { free: 'pencil', line: 'slash', square: 'square', circle: 'circle', cells: 'grid-2x2', move: 'move', eraser: 'eraser' };

/** How long Discard waits for its second tap, which alone throws the sketch away. */
const DISCARD_ARMED_MS = 3000;

/** A button of the tray: an icon, named for a screen reader; it says what it asks for in `data-sketch`, as `do` or `do:value`. */
const trayButton = (asks: string, icon: SketchIconName, name: string, more = ''): string => `<button type="button" data-sketch="${asks}" aria-label="${name}" ${more}>${sketchIcon(icon)}</button>`;

/** A mark of the palette: its icon, the ink it draws in, and its name under them. */
const markButton = (asks: string, icon: SketchIconName, ink: string, name: string): string => `<button type="button" data-sketch="${asks}" data-ink="${ink}" aria-pressed="false">${sketchIcon(icon)}<i style="background: ${ink}"></i><b>${name}</b></button>`;

/**
 * The sketch's tools as the page holds them: a tray at the side, and the palette of marks that
 * opens beside it. The tray's first button is the mark in hand, the palette's opener.
 */
export function sketchControlsHtml(): string {
  const tool = (which: SketchTool): string => trayButton(`tool:${which}`, TOOL_ICONS[which], TOOL_NAMES[which], 'aria-pressed="false"');
  const draw = [
    `<button type="button" data-sketch="marks" class="mark" aria-label="Brush" aria-pressed="true" aria-expanded="false">${sketchIcon(PEN_ICONS.wall)}<i></i></button>`,
    tool('eraser'),
    '<hr>',
    tool('free'),
    tool('line'),
    tool('square'),
    tool('circle'),
    tool('cells'),
    tool('move'),
    trayButton('whole', 'scissors', 'Eraser rubs out only what it touches', 'aria-pressed="false"'),
    trayButton('undo', 'undo-2', 'Undo last line'),
    trayButton('descend', 'arrow-up-down', 'Steps lead down', 'aria-pressed="false"'),
    trayButton('turn', 'rotate-cw', 'Steps wider than long', 'aria-pressed="false"'),
    '<hr>',
    trayButton('grid:down', 'minus', 'Smaller squares'),
    trayButton('grid:up', 'plus', 'Larger squares'),
    '<output class="wide" aria-label="Square size"></output>',
    '<hr>',
    trayButton('cancel', 'x', 'Discard the sketch', `data-armed-ms="${DISCARD_ARMED_MS}"`),
    trayButton('done', 'check', 'Make map', 'class="go"'),
  ];
  const kept = [trayButton('back', 'pencil-line', 'Back to the sketch'), trayButton('keep', 'check', 'Keep this map', 'class="go"')];
  const marks = [...MARK_PENS.map((pen) => markButton(`pen:${pen}`, PEN_ICONS[pen], SKETCH_INKS[pen], PEN_NAMES[pen])), ...SKETCH_BRUSHES.map((brush) => markButton(`brush:${brush}`, BRUSH_ICONS[brush], SKETCH_BRUSH_INKS[brush], BRUSH_NAMES[brush]))];
  const tray = `<div class="tray">${trayButton('hide', 'panel-left-close', 'Hide the sketch tools', 'class="wide"')}<div class="set" data-set="draw">${draw.join('')}</div><div class="set" data-set="kept" hidden>${kept.join('')}</div></div>`;
  return `<div id="sketch" hidden>${trayButton('show', 'panel-left-open', 'Show the sketch tools', 'class="show"')}${tray}<div class="marks" hidden>${marks.join('')}</div></div>`;
}

/** A tray at the left's middle, which slides off the glass and leaves one button to bring it back; the players' pencil, whose ink a sketch does not draw in, is gone while it shows. */
export const SKETCH_CONTROLS_CSS = `
  #sketch:not([hidden]) + #pencil { display: none; }
  #sketch .tray, #sketch .marks, #sketch .show { position: fixed; z-index: 2; top: 50%; border: 1px solid rgba(255, 255, 255, 0.2); background: #1e1e1e; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.5); transition: transform 0.2s ease-out; }
  #sketch .tray { left: 16px; transform: translateY(-50%); display: grid; grid-template-columns: 56px 56px; gap: 6px; padding: 8px; border-radius: 16px; }
  #sketch.away .tray { transform: translate(-200px, -50%); }
  #sketch .show { left: 0; width: 44px; height: 88px; border-left: 0; border-radius: 0 12px 12px 0; transform: translate(-60px, -50%); }
  #sketch.away .show { transform: translateY(-50%); }
  #sketch .set { display: contents; }
  #sketch .wide, #sketch hr { grid-column: span 2; }
  #sketch hr { width: 100%; height: 1px; margin: 2px 0; border: 0; background: rgba(255, 255, 255, 0.2); }
  #sketch output { text-align: center; color: #ddd; font: 600 15px system-ui, sans-serif; }
  #sketch button { position: relative; display: flex; align-items: center; justify-content: center; width: 56px; height: 56px; padding: 0; border-radius: 10px; border: 1px solid transparent; background: transparent; color: #ddd; touch-action: manipulation; }
  #sketch button.wide { width: 100%; height: 36px; color: #999; }
  #sketch button svg { width: 26px; height: 26px; }
  #sketch button[aria-pressed="true"], #sketch button.go { background: #6c4fd3; color: #fff; }
  #sketch button.armed { background: #b3261e; color: #fff; }
  #sketch button.armed::after { content: 'Tap again to discard'; position: absolute; left: 68px; top: 50%; transform: translateY(-50%); padding: 8px 12px; border-radius: 8px; background: #b3261e; color: #fff; font: 600 15px system-ui, sans-serif; white-space: nowrap; }
  #sketch button:disabled { opacity: 0.5; }
  #sketch .mark i { position: absolute; left: 10px; right: 10px; bottom: 5px; height: 4px; border-radius: 2px; }
  #sketch .mark::before { content: ''; position: absolute; right: 4px; top: 4px; border: 4px solid transparent; border-top-color: currentColor; border-right-color: currentColor; opacity: 0.7; }
  #sketch .marks { left: 162px; transform: translateY(-50%); display: grid; grid-template-columns: repeat(4, 104px); gap: 6px; padding: 8px; border-radius: 16px; }
  #sketch .marks button { flex-direction: column; gap: 6px; width: 104px; height: 88px; font: 600 14px system-ui, sans-serif; }
  #sketch .marks button i { width: 44px; height: 4px; border-radius: 2px; }
  #sketch .marks button b { font-weight: 600; }
  #sketch[hidden], #sketch [hidden], #sketch.away .marks { display: none; }
`;

/**
 * The battlemap sketch's tools on the table's page: tells Atlas what was tapped (`tell`) and
 * returns what draws them as Atlas says the sketch stands. The tray holds the mark in hand or the
 * eraser, how a press draws, the last line's undo, the squares' size and the sketch's end; a tap on
 * the mark opens the palette of every mark. While the map made of the sketch is shown it is drawn
 * on with the same tools, and two more buttons stand: back to the sketch, and keep the map. Discard asks for a second tap, since a hand
 * that rests on the glass taps what lies under it.
 *
 * Self-contained: `tablePageHtml` writes this function's own text into the page, so it names
 * nothing outside itself but what it is handed and the browser.
 */
export function tableSketchControls(tell: (note: object) => void): (note: { on?: boolean; grid?: number; pen?: string; brush?: string; tool?: string; whole?: boolean; descend?: boolean; across?: boolean; busy?: boolean; preview?: boolean; sheet?: boolean }) => void {
  const bar = document.querySelector<HTMLElement>('#sketch');
  const buttons = bar ? [...bar.querySelectorAll<HTMLButtonElement>('button')] : [];
  const sets = bar ? [...bar.querySelectorAll<HTMLElement>('.set')] : [];
  const marks = bar?.querySelector<HTMLElement>('.marks');
  const inHand = bar?.querySelector<HTMLElement>('.mark');
  const squares = bar?.querySelector('output');
  // What the page alone knows: the way to draw the eraser took the place of, which the mark's button takes up again
  let shape = 'free';
  let erasing = false;
  // Move draws nothing either: the mark's button takes the way to draw up again from it too
  let idle = false;
  const openMarks = (open: boolean): void => {
    if (marks) marks.hidden = !open;
    inHand?.setAttribute('aria-expanded', String(open));
  };
  const asked = (button: HTMLElement): string[] => (button.dataset.sketch ?? '').split(':');
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const [act, value] = asked(button);
      if (act === 'hide' || act === 'show') return bar?.classList.toggle('away', act === 'hide');
      if (act === 'marks') {
        openMarks(marks?.hidden === true);
        if (idle) tell({ t: 'sketch', do: 'tool', value: shape });
        return;
      }
      openMarks(false);
      if (act === 'cancel' && !button.classList.contains('armed')) {
        button.classList.add('armed');
        window.setTimeout(() => button.classList.remove('armed'), Number(button.dataset.armedMs));
        return;
      }
      tell(value === undefined ? { t: 'sketch', do: act } : { t: 'sketch', do: act, value });
    });
  }
  return (note) => {
    if (!bar) return;
    bar.hidden = note.on !== true;
    // A sketch starts with its tools out
    if (note.on !== true) bar.classList.remove('away');
    if (note.on !== true || note.preview === true || note.busy === true) openMarks(false);
    erasing = note.tool === 'eraser';
    idle = erasing || note.tool === 'move';
    if (!idle && note.tool !== undefined) shape = note.tool;
    for (const set of sets) set.hidden = set.dataset.set === 'kept' && note.preview !== true;
    if (squares) {
      squares.textContent = `${note.grid ?? 1}″`;
      squares.hidden = note.preview === true;
    }
    const held = note.pen === 'brush' ? `brush:${note.brush}` : `pen:${note.pen}`;
    for (const button of buttons) {
      const [act, value] = asked(button);
      if (act === 'pen' || act === 'brush') {
        const picked = button.dataset.sketch === held;
        button.setAttribute('aria-pressed', String(picked));
        const icon = picked ? button.querySelector('svg') : null;
        const ink = inHand?.querySelector('i');
        if (icon && inHand && ink) {
          inHand.querySelector('svg')?.replaceWith(icon.cloneNode(true));
          ink.style.background = button.dataset.ink ?? '';
        }
      }
      else if (act === 'marks') button.setAttribute('aria-pressed', String(!idle));
      else if (act === 'tool') button.setAttribute('aria-pressed', String(value === (value === 'eraser' || value === 'move' ? note.tool : shape)));
      else if (act === 'whole') button.setAttribute('aria-pressed', String(note.whole === false));
      else if (act === 'descend') button.setAttribute('aria-pressed', String(note.descend === true));
      else if (act === 'turn') button.setAttribute('aria-pressed', String(note.across === true));
      // The eraser's switch stands with the eraser
      if (act === 'whole') button.hidden = !erasing;
      // The steps' switches are for the steps' brushes only
      if (act === 'descend' || act === 'turn') button.hidden = !(note.pen === 'brush' && /Steps$/.test(note.brush ?? ''));
      else if (act === 'cancel' && note.on !== true) button.classList.remove('armed');
      // On the map its squares are set and it is not thrown away by a tap; a kept map taken up again has no sketch to go back to
      if (act === 'grid' || act === 'cancel') button.hidden = note.preview === true;
      if (act === 'back') button.hidden = note.sheet === false;
      if (act === 'done') button.setAttribute('aria-label', note.preview === true ? 'Draw the map anew' : 'Make map');
      if (act !== 'hide' && act !== 'show') button.disabled = note.busy === true;
    }
  };
}
