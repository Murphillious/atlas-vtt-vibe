import type { PlayerTokenMoves } from '../playerMoves/PlayerTokenMoves';
import { fromWorld } from '../playerMoves/windowPoint';
import type { PlayerFrame } from '../types/playerFrame';
import { playerWindowWorldPoint, type Point } from './playerWindowPoint';
import type { TablePointers, TappedPin } from './TablePointers';

/** A place on the players' picture as a stream's page names it: shares of its width and height from its top left corner. */
export interface PicturePlace {
  readonly x: number;
  readonly y: number;
}

/** The first of the pointer numbers a stream's fingers have: far above any the player window's own pointers get. */
export const STREAM_POINTER_BASE = 1_000_000;

/** What a stream's fingers read of the player window. */
export interface StreamFingerInputs {
  /** What presses on the players' picture draw and tap; null while the window takes none. */
  pointers(): TablePointers | null;
  /** The window's mover of tokens; null while no scene is presented. */
  moves(): PlayerTokenMoves | null;
  /** The frame players are shown live now, which the stream shows point for point; null while they see none. */
  liveFrame(): PlayerFrame | null;
  /** That frame as the window's mover reads it; null while no token can be moved. */
  moveFrame(): PlayerFrame | null;
  /** How far the stream turns the picture on its glass, degrees clockwise. */
  turn(): number;
}

/**
 * A picture drawn for another screen (a stream's) covers the player window scaled: the frame with the scale the
 * window of `box` shows it at, by which a point of the window is a place on the map (`toWorld`).
 */
export function coveringFrame(frame: PlayerFrame, box: { readonly clientWidth: number; readonly clientHeight: number }): PlayerFrame {
  const cover = Math.max(box.clientWidth * frame.resolution / frame.width, box.clientHeight * frame.resolution / frame.height);
  return cover > 0 && Number.isFinite(cover) ? { ...frame, scale: frame.scale * cover } : frame;
}

/**
 * The fingers on a stream of the players' picture: each does what a press on the player window does. One that comes
 * down on a token it may take moves it, through the window's one mover (`PlayerTokenMoves`); any other draws a line
 * or taps a pin (`TablePointers`). Their places are shares of the picture, which is the frame players are shown now;
 * while they see no live frame a finger takes nothing, and one that held something loses it.
 */
export class StreamFingers {
  /** The fingers that hold a token. */
  private readonly onTokens = new Set<number>();

  constructor(private readonly inputs: StreamFingerInputs) {}

  /** A finger came down, moved, let go or was lost. Returns the pin a finger that let go has tapped. */
  pointer(kind: 'down' | 'move' | 'up' | 'cancel', id: number, places: readonly PicturePlace[]): TappedPin | null {
    const pointers = this.inputs.pointers();
    if (!pointers) return null;
    const pointer = STREAM_POINTER_BASE + id;
    const frame = this.inputs.liveFrame();
    if (kind === 'cancel' || frame === null || !(frame.scale > 0)) {
      this.dropToken(pointer);
      pointers.up(pointer, null);
      return null;
    }
    // The stream's glass, in the frame's points; the picture lies on it turned as the stream turns it
    const turn = this.inputs.turn();
    const box = { width: frame.width / frame.resolution, height: frame.height / frame.resolution };
    const glass = turn === 90 || turn === 270 ? { width: box.height, height: box.width } : box;
    const centre = { x: glass.width / 2, y: glass.height / 2 };
    const world = places.flatMap(({ x, y }) => playerWindowWorldPoint({ x: x * glass.width, y: y * glass.height }, centre, box, frame, turn) ?? []);
    const last = world[world.length - 1];
    if (last === undefined) return null;
    if (this.token(kind, pointer, last)) return null;
    // The stream shows the frame point for point, so one pixel of its glass is one point of the frame
    if (kind === 'down') pointers.down(pointer, last, 1 / frame.scale);
    else if (kind === 'move') pointers.move(pointer, world);
    else return pointers.up(pointer, last);
    return null;
  }

  /** Whether a press at a place on the map takes a token: it then is the mover's, and draws and taps nothing. */
  takesToken(world: Point): boolean {
    const frame = this.inputs.moveFrame();
    return frame !== null && this.inputs.moves()?.takes(fromWorld(world, frame), false) === true;
  }

  /** The stream ended, or another scene is presented: its fingers are lost, and what they held goes back. */
  cancelAll(): void {
    for (const pointer of [...this.onTokens]) this.dropToken(pointer);
    this.inputs.pointers()?.cancelAll((pointer) => pointer >= STREAM_POINTER_BASE);
  }

  private dropToken(pointer: number): void {
    if (this.onTokens.delete(pointer)) this.inputs.moves()?.cancel(pointer);
  }

  /** The finger at a place on the map as the window's mover hears it: true where it takes or holds a token. */
  private token(kind: 'down' | 'move' | 'up', pointer: number, world: Point): boolean {
    const moves = this.inputs.moves();
    const frame = this.inputs.moveFrame();
    if (!moves || !frame) {
      this.dropToken(pointer);
      return false;
    }
    const at = fromWorld(world, frame);
    if (kind === 'down') {
      if (!moves.press(pointer, at, false)) return false;
      this.onTokens.add(pointer);
      return true;
    }
    if (!this.onTokens.has(pointer)) return false;
    if (kind === 'move') moves.moveTo(pointer, at);
    else {
      this.onTokens.delete(pointer);
      moves.lift(pointer, at);
    }
    return true;
  }
}
