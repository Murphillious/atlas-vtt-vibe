import { STEADY_SLACK } from '../annotations/penStroke';
import { movedPast } from '../input/longPress';
import type { DrawLook, DrawShapeMode } from '../online/protocol/draw';
import type { PlayerFrameSource } from './PlayerFrameMirror';
import { PlayerWindowStrokes } from './PlayerWindowStrokes';
import type { Point } from './playerWindowPoint';
import type { TableStore } from './tableStore';

export interface TablePointerInputs {
  /** Whether presses draw and tap pins at all (the player view's setting). */
  enabled(): boolean;
  /** Whether a press at `at` takes a token (`PlayerTokenMoves`): it then is the token's, and draws and taps nothing. */
  takesToken?(at: Point): boolean;
  /** The view whose scene players are shown. */
  source(): PlayerFrameSource | null;
  /** Whether a press on the bare map draws a line (the GM allows it and the pencil is on). */
  drawing(): boolean;
  /** The ink a line is drawn in. */
  look(): DrawLook;
  /** Whether every press draws, on a token or a pin as on the bare map: a battlemap sketch is drawn on the picture. */
  drawsOnly?(): boolean;
  /** What a press draws; a pen's line without it. */
  shape?(): DrawShapeMode;
  /** What a press takes away at a world point, within `reach` world pixels, in place of drawing; null or absent while presses draw. */
  eraser?(): ((at: Point, reach: number) => void) | null;
  /** What a press takes hold of at a world point, within `reach` world pixels, to drag it in place of drawing; null or absent while presses draw. */
  mover?(): ((at: Point, reach: number) => TableGrab | null) | null;
}

/** What a pointer drags: it follows the pointer, and is let go where it lies (`kept`) or put back. */
export interface TableGrab {
  to(at: Point): void;
  end(kept: boolean): void;
}

/** A pin players are shown, as a tap on it names it. */
export interface TappedPin {
  readonly id: string;
  readonly name: string;
}

/** How far from a line an erasing fingertip may pass and still take it, in pixels of the glass. */
const ERASE_REACH = 14;

/** How far from a pin a fingertip may come down and still mean it, in pixels of the glass. */
const PIN_REACH = 24;

/** What a pointer holds: a line, a pin or a thing to drag that it came down on, from where, and whether it has left that place yet. */
interface Held {
  readonly kind: 'line' | 'pin' | 'erase' | 'grab';
  /** What the pointer drags (`kind` grab). */
  readonly grab?: TableGrab;
  /** What the pointer takes away where it goes (`kind` erase). */
  readonly erase?: (at: Point, reach: number) => void;
  /** The pin it came down on (`kind` pin). */
  readonly pin?: TappedPin;
  readonly source: PlayerFrameSource;
  readonly pressed: Point;
  /** How much of the map one pixel of the glass shows under this pointer, in world pixels. */
  readonly glass: number;
  /** A press that never leaves its place is a tap: it draws nothing and leaves no undo step. */
  dragging: boolean;
}

/**
 * What presses on the players' picture do besides moving tokens, wherever the picture stands: in the
 * player window or streamed to a board. A pointer that comes down on a token it may take is the
 * token's (`PlayerTokenMoves`) and does nothing here; one that comes down on the bare map draws a
 * line while the pencil is on (`PlayerWindowStrokes`), and does nothing otherwise. One that comes
 * down on a pin players are shown and lets go in place has tapped it (`up` names the pin), and
 * draws nothing. Pointers are
 * told by map position, so whoever hears them turns their own glass into the map first. Several
 * pointers act at once, each on its own line.
 */
export class TablePointers {
  private readonly held = new Map<number, Held>();
  private strokes: PlayerWindowStrokes | null = null;
  private store: TableStore | null = null;
  private source: PlayerFrameSource | null = null;

  constructor(private readonly inputs: TablePointerInputs) {}

  /** A pointer came down at `at`, where one pixel of its glass shows `glass` world pixels; true where it took a pin or began a line. */
  down(pointer: number, at: Point, glass: number): boolean {
    if (!this.inputs.enabled() || this.held.has(pointer)) return false;
    const source = this.inputs.source();
    const store = source?.tableStore;
    if (!source || !store) return false;
    this.scene(store, source);
    const drawsOnly = this.inputs.drawsOnly?.() === true;
    if (!drawsOnly && this.inputs.takesToken?.(at) === true) return false;
    let kind: Held['kind'];
    const erase = this.inputs.eraser?.() ?? null;
    const mover = this.inputs.mover?.() ?? null;
    let grab: TableGrab | null = null;
    const pin = drawsOnly ? null : source.playerPinAt?.(at.x, at.y, PIN_REACH * glass) ?? null;
    if (pin !== null) {
      kind = 'pin';
    } else if (mover !== null) {
      // Move draws nothing: a press beside every line does nothing at all
      grab = mover(at, ERASE_REACH * glass);
      if (grab === null) return false;
      kind = 'grab';
    } else if (erase !== null) {
      erase(at, ERASE_REACH * glass);
      kind = 'erase';
    } else {
      // The line trails the finger by the same few pixels of glass at any zoom
      if (!this.inputs.drawing() || this.strokes?.press(pointer, at, this.inputs.look(), STEADY_SLACK * glass, this.inputs.shape?.()) !== true) return false;
      kind = 'line';
    }
    this.held.set(pointer, { kind, source, pressed: at, glass, dragging: false, ...(pin !== null && { pin }), ...(kind === 'erase' && erase !== null && { erase }), ...(grab !== null && { grab }) });
    return true;
  }

  /** The pointer moved through `places`, the last of them where it is now. */
  move(pointer: number, places: readonly Point[]): void {
    const held = this.held.get(pointer);
    const last = places[places.length - 1];
    if (held === undefined || last === undefined || this.inputs.source() !== held.source) return;
    if (held.kind === 'erase') {
      for (const place of places) held.erase?.(place, ERASE_REACH * held.glass);
      return;
    }
    const onGlass = (point: Point): Point => ({ x: point.x / held.glass, y: point.y / held.glass });
    // A fingertip on a board rolls as it lifts: on a pin, which nothing drags, it has left only once it is off the pin
    const slop = held.kind === 'pin' ? PIN_REACH : undefined;
    held.dragging ||= places.some((place) => movedPast(onGlass(held.pressed), onGlass(place), slop));
    if (!held.dragging) return;
    if (held.kind === 'line') this.strokes?.move(pointer, places);
    else if (held.kind === 'grab') held.grab?.to(last);
  }

  /**
   * The pointer let go at `at`; null where it was lost, which leaves no line.
   * Returns the pin it tapped: one it came down on and never left.
   */
  up(pointer: number, at: Point | null): TappedPin | null {
    const held = this.held.get(pointer);
    if (held === undefined) return null;
    this.held.delete(pointer);
    const kept = at !== null && held.dragging && this.inputs.source() === held.source;
    if (held.kind === 'erase') return null;
    if (held.kind === 'grab') {
      held.grab?.end(kept);
      return null;
    }
    if (held.kind === 'pin') return at !== null && !held.dragging && this.inputs.source() === held.source ? held.pin ?? null : null;
    if (kept) this.strokes?.release(pointer);
    else this.strokes?.cancel(pointer);
    return null;
  }

  /** Whether `pointer` holds a pin or draws a line. */
  holds(pointer: number): boolean {
    return this.held.has(pointer);
  }

  /** Follows the setting and the pencil: switched off, what is held goes back; without the pencil, lines under way go. */
  refresh(): void {
    if (!this.inputs.enabled()) this.cancelAll();
    else if (!this.inputs.drawing()) this.cancelAll((pointer) => this.held.get(pointer)?.kind === 'line');
  }

  /** Every pointer is lost at once, or every one that `only` names. */
  cancelAll(only: (pointer: number) => boolean = () => true): void {
    for (const pointer of [...this.held.keys()]) if (only(pointer)) this.up(pointer, null);
  }

  stop(): void {
    this.cancelAll();
    this.strokes = null;
    this.store = null;
    this.source = null;
  }

  /** The lines of the scene players are shown: another scene's store gets its own, and the last one's end. */
  private scene(store: TableStore, source: PlayerFrameSource): void {
    this.source = source;
    if (this.store === store) return;
    this.cancelAll();
    this.store = store;
    this.strokes = new PlayerWindowStrokes(store, {
      mapSize: () => this.source?.getMapSize?.() ?? null,
      show: (strokes) => this.source?.showTableStrokes?.(strokes),
    });
  }
}
