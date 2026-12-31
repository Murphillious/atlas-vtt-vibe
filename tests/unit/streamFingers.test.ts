import { describe, expect, it, vi } from 'vitest';
import type { PlayerTokenMoves } from '../../src/app/playerMoves/PlayerTokenMoves';
import { coveringFrame, STREAM_POINTER_BASE, StreamFingers } from '../../src/app/services/StreamFingers';
import type { TablePointers } from '../../src/app/services/TablePointers';
import type { PlayerFrame } from '../../src/app/types/playerFrame';

/** The stream shows a picture of 1000 by 500 points whose middle is the map's (500, 250), point for point. */
const FRAME: PlayerFrame = { width: 1000, height: 500, resolution: 1, antialias: false, centerX: 500, centerY: 250, scale: 1 };

function board() {
  const moves = {
    // The mover takes a token at the picture's middle
    press: vi.fn((_pointer: number, at: { x: number; y: number }) => Math.hypot(at.x, at.y) < 30),
    takes: vi.fn((at: { x: number; y: number }) => Math.hypot(at.x, at.y) < 30),
    moveTo: vi.fn(),
    lift: vi.fn(),
    cancel: vi.fn(),
  };
  const pointers = { down: vi.fn(() => true), move: vi.fn(), up: vi.fn(() => ({ id: 'inn', name: 'The Cutlass' })), cancelAll: vi.fn() };
  const state = { live: FRAME as PlayerFrame | null, moving: FRAME as PlayerFrame | null, turn: 0 };
  const fingers = new StreamFingers({
    pointers: () => pointers as unknown as TablePointers,
    moves: () => moves as unknown as PlayerTokenMoves,
    liveFrame: () => state.live,
    moveFrame: () => state.moving,
    turn: () => state.turn,
  });
  return { moves, pointers, state, fingers };
}

describe('fingers on a stream of the players\' picture', () => {
  it('move the token they came down on through the window\'s mover, by places from the picture\'s middle', () => {
    const b = board();
    expect(b.fingers.pointer('down', 3, [{ x: 0.5, y: 0.5 }])).toBeNull();
    b.fingers.pointer('move', 3, [{ x: 0.55, y: 0.5 }, { x: 0.6, y: 0.6 }]);
    b.fingers.pointer('up', 3, [{ x: 0.7, y: 0.6 }]);
    const pointer = STREAM_POINTER_BASE + 3;
    expect(b.moves.press).toHaveBeenCalledWith(pointer, { x: 0, y: 0 }, false);
    expect(b.moves.moveTo).toHaveBeenCalledWith(pointer, { x: 100, y: 50 });
    expect(b.moves.lift).toHaveBeenCalledWith(pointer, { x: 200, y: 50 });
    expect(b.pointers.down).not.toHaveBeenCalled();
    expect(b.pointers.move).not.toHaveBeenCalled();
    expect(b.pointers.up).not.toHaveBeenCalled();
  });

  it('draw and tap on the bare map, and name the pin a finger tapped', () => {
    const b = board();
    b.fingers.pointer('down', 4, [{ x: 0.1, y: 0.2 }]);
    b.fingers.pointer('move', 4, [{ x: 0.2, y: 0.2 }]);
    expect(b.fingers.pointer('up', 4, [{ x: 0.2, y: 0.2 }])).toEqual({ id: 'inn', name: 'The Cutlass' });
    const pointer = STREAM_POINTER_BASE + 4;
    expect(b.pointers.down).toHaveBeenCalledWith(pointer, { x: 100, y: 100 }, 1);
    expect(b.pointers.move).toHaveBeenCalledWith(pointer, [{ x: 200, y: 100 }]);
    expect(b.moves.moveTo).not.toHaveBeenCalled();
    expect(b.moves.lift).not.toHaveBeenCalled();
  });

  it('follow the stream\'s turn of the picture', () => {
    const b = board();
    b.state.turn = 180;
    b.fingers.pointer('down', 1, [{ x: 0.1, y: 0.2 }]);
    const [, at] = b.pointers.down.mock.calls[0] as unknown as [number, { x: number; y: number }];
    expect(at.x).toBeCloseTo(900);
    expect(at.y).toBeCloseTo(400);
  });

  it('put a token back for a finger that is lost, when the picture is held, and when the stream ends', () => {
    const b = board();
    b.fingers.pointer('down', 1, [{ x: 0.5, y: 0.5 }]);
    b.fingers.pointer('cancel', 1, []);
    expect(b.moves.cancel).toHaveBeenCalledWith(STREAM_POINTER_BASE + 1);

    b.fingers.pointer('down', 2, [{ x: 0.5, y: 0.5 }]);
    b.state.live = null;
    b.fingers.pointer('move', 2, [{ x: 0.6, y: 0.5 }]);
    expect(b.moves.cancel).toHaveBeenCalledWith(STREAM_POINTER_BASE + 2);
    b.state.live = FRAME;
    // It holds nothing any more: what it does next is the bare map's
    b.fingers.pointer('move', 2, [{ x: 0.6, y: 0.5 }]);
    expect(b.moves.moveTo).not.toHaveBeenCalled();

    b.fingers.pointer('down', 3, [{ x: 0.5, y: 0.5 }]);
    b.fingers.cancelAll();
    expect(b.moves.cancel).toHaveBeenCalledWith(STREAM_POINTER_BASE + 3);
    expect(b.moves.cancel).toHaveBeenCalledTimes(3);
    expect(b.pointers.cancelAll).toHaveBeenCalledTimes(1);
  });

  it('leave every token alone while none can be moved (a battlemap is sketched): the finger draws', () => {
    const b = board();
    b.state.moving = null;
    b.fingers.pointer('down', 1, [{ x: 0.5, y: 0.5 }]);
    expect(b.moves.press).not.toHaveBeenCalled();
    expect(b.pointers.down).toHaveBeenCalledWith(STREAM_POINTER_BASE + 1, { x: 500, y: 250 }, 1);
  });

  it('say whether a press on the map takes a token, for the window\'s own presses', () => {
    const b = board();
    expect(b.fingers.takesToken({ x: 500, y: 250 })).toBe(true);
    expect(b.fingers.takesToken({ x: 100, y: 100 })).toBe(false);
    b.state.moving = null;
    expect(b.fingers.takesToken({ x: 500, y: 250 })).toBe(false);
  });

  it('read a picture drawn for a stream\'s screen at the scale the window shows it', () => {
    // A picture of 2000 by 1000 points covers a window of 1000 by 800 at 0.8 of its size
    const frame = { ...FRAME, width: 4000, height: 2000, resolution: 2, scale: 1.5 };
    expect(coveringFrame(frame, { clientWidth: 1000, clientHeight: 800 }).scale).toBeCloseTo(1.2);
    expect(coveringFrame(frame, { clientWidth: 0, clientHeight: 0 })).toBe(frame);
  });
});
