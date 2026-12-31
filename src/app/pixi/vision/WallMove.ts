import type { StoreApi } from 'zustand';
import type { ViewAtlasState } from '../../storeFactory';
import { abandonHistoryTransaction, beginHistoryTransaction, endHistoryTransaction } from '../../stores/history';
import { levelObjects } from '../../levels/levelObjects';
import type { Point } from '../../types/visionTypes';
import { jointsOf, placesOf, shiftOntoWallEnd, shifted, stayingEnds, type WallPlace } from '../lighting/wallMoves';
import { dragThreshold } from '../utils/pointerReach';

/** Screen pixels pressed walls must travel before they follow the pointer: less is a click. */
const DRAG_THRESHOLD = 3;

/** Walls held by the pointer, as they were when it pressed. */
interface HeldWalls {
  pressedAt: Point;
  start: WallPlace[];
  joints: Point[];
  /** The ends of the walls that stay, which the moved ones may land on. */
  staying: Point[];
  /** The walls have followed the pointer; their history transaction is open. */
  moved: boolean;
}

/**
 * Moves whole walls with the pointer: the walls of a selection, so a room's ring or a wall line,
 * all by the same shift and in one undo step. Walls that stay keep their ends, so a moved wall
 * lets go of the joints it shared with them.
 */
export class WallMove {
  private held: HeldWalls | null = null;

  constructor(private readonly store: StoreApi<ViewAtlasState>, private readonly zoom: () => number) {}

  /** The walls `ids` are pressed at `pressedAt`: they follow the pointer once it leaves the click's reach. */
  hold(ids: readonly string[], pressedAt: Point): void {
    this.end();
    const { walls } = levelObjects(this.store.getState());
    const start = placesOf(ids, walls);
    if (start.length === 0) return;
    this.held = { pressedAt, start, joints: jointsOf(start), staying: stayingEnds(walls, new Set(ids)), moved: false };
  }

  /** Walls are held, moved or not yet. */
  get active(): boolean {
    return this.held !== null;
  }

  /** The held walls follow the pointer to `to`, an end of theirs landing on a wall end close by unless `free` (Alt). */
  to(to: Point, free: boolean): void {
    const held = this.held;
    if (!held) return;
    const zoom = this.zoom();
    const shift = { x: to.x - held.pressedAt.x, y: to.y - held.pressedAt.y };
    if (!held.moved && Math.hypot(shift.x, shift.y) < dragThreshold(DRAG_THRESHOLD) / zoom) return;
    if (!held.moved) {
      // Every step of the drag writes to the store; the transaction folds them into one undo step.
      held.moved = true;
      beginHistoryTransaction(this.store);
    }
    const landed = free ? shift : shiftOntoWallEnd(held.joints, held.staying, shift, zoom);
    this.store.getState().placeWalls(shifted(held.start, landed));
  }

  /** The pointer lets go: the walls stay where they are. */
  end(): void {
    const held = this.held;
    this.held = null;
    if (held?.moved) endHistoryTransaction(this.store);
  }

  /** The press is lost: the walls go back where they were taken from, and no undo step is left. */
  cancel(): void {
    const held = this.held;
    this.held = null;
    if (!held?.moved) return;
    this.store.getState().placeWalls(held.start);
    abandonHistoryTransaction(this.store);
  }
}
