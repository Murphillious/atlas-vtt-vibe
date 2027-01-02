/**
 * Every drag ruler of a map: the GM's own (`gm`, driven by the pointer on the map) and one per token
 * dragged on the player window, by a finger on the board or the mouse (`TableDragRulers`). The
 * window's drags are read from the drags themselves (`windowDragWays`) whenever the store changes,
 * which every step of a drag does, and once more when that change has been dealt with, since a drag
 * may end after its last write.
 */

import type { StoreApi } from 'zustand';
import type { Point } from '../../grid/hexGeometry';
import { windowDragWays } from '../../playerMoves/heldOnWindow';
import type { ViewAtlasState } from '../../storeFactory';
import type { TokenEntity } from '../../types';
import type { HistoryHost } from '../../stores/history';
import type { LayerVisibility } from '../playerSafeFrame';
import type { DragRuler, DragRulerPath } from './DragRuler';
import { TableDragRulers } from './TableDragRulers';

type RulerStore = Pick<StoreApi<ViewAtlasState>, 'getState' | 'subscribe'> & HistoryHost;

/** Where each token dragged on the player window was taken from: the first point of its way. */
export function tableDragStarts(ways: ReadonlyMap<string, readonly Point[]>): Map<string, Point> {
  return new Map([...ways].flatMap(([tokenId, [start]]) => (start ? [[tokenId, start] as const] : [])));
}

export class TokenDragRulers {
  /** The ruler of the GM's own drag. */
  readonly gm: DragRuler;
  private readonly table: TableDragRulers;
  private stopFollowing: (() => void) | null;

  /**
   * `makeRuler(table)` makes a ruler of the map: the GM's own, or one of a token dragged on the player window.
   * `prepare` has the speed of a token read that the window's drag has taken (`TokenMovement.prepare`).
   */
  constructor(makeRuler: (table: boolean) => DragRuler, store: RulerStore, prepare?: (token: TokenEntity) => void) {
    this.gm = makeRuler(false);
    this.table = new TableDragRulers(() => makeRuler(true), store, prepare);
    const follow = (): void => {
      if (this.stopFollowing) this.table.show(tableDragStarts(windowDragWays(store)));
    };
    this.stopFollowing = store.subscribe(() => {
      follow();
      queueMicrotask(follow);
    });
  }

  /** The path the GM's own ruler shows (`DragRuler.path`). */
  path(): DragRulerPath | null {
    return this.gm.path();
  }

  getPlayerViewLayers(isSeen?: (tokenId: string) => boolean): LayerVisibility[] {
    return [...this.gm.getPlayerViewLayers(isSeen), ...this.table.getPlayerViewLayers(isSeen)];
  }

  standFor(zoom: number): () => void {
    const restores = [this.gm.standFor(zoom), this.table.standFor(zoom)];
    return () => restores.forEach((restore) => restore());
  }

  refreshVisibility(): void {
    this.gm.refreshVisibility();
    this.table.refreshVisibility();
  }

  destroy(): void {
    this.stopFollowing?.();
    this.stopFollowing = null;
    this.gm.destroy();
    this.table.destroy();
  }
}
