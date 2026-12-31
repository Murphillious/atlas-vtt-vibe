import type { TvRotation } from '../services/tableTvSettings';
import type { PlayerFrame } from '../types/playerFrame';
import type { PlayerMoveScene } from './moveScene';
import type { Point } from './windowPoint';

/** The player window as moving tokens on it reads it. */
export interface MoveWindow {
  /** The scene it shows, or null while that lets nobody move tokens. */
  scene(): PlayerMoveScene | null;
  /** The picture players see live now; null while they see none (the curtain, a held picture, the TV's set-up). */
  frame(): PlayerFrame | null;
  /** How the table TV turns the picture. */
  rotation(): TvRotation;
}

/** A pointer pressed on a token: who it is to the drags, which token, and where it was pressed. */
export interface Finger {
  readonly mover: string;
  readonly tokenId: string;
  readonly from: Point;
  readonly mouse: boolean;
  /** Where the token's middle lies from the pointer in world pixels, from when it drags it; null while it only rests on it. */
  grip: Point | null;
}
