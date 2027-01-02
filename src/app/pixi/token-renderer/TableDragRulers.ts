/**
 * The rulers of the tokens dragged on the player window: one drag ruler per token, each measuring
 * from where its token was taken to where the token is now, as the GM's own drag is measured
 * (snapping, difficult terrain, movement steps). Several show at once, one per finger.
 * They are always drawn, whatever the GM's drag distance setting says (vibe/DECISIONS.md, V-20270102a).
 */

import type { StoreApi } from 'zustand';
import type { Point } from '../../grid/hexGeometry';
import { levelObjects } from '../../levels/levelObjects';
import type { ViewAtlasState } from '../../storeFactory';
import type { TokenEntity } from '../../types';
import { mapTokens } from '../../tokens/offMap';
import type { LayerVisibility } from '../playerSafeFrame';
import type { DragRuler } from './DragRuler';

interface Shown {
  readonly ruler: DragRuler;
  readonly start: Point;
  /** Where the token was when the ruler was last drawn. */
  at: Point | null;
}

const samePlace = (a: Point, b: Point): boolean => a.x === b.x && a.y === b.y;

export class TableDragRulers {
  private readonly shown = new Map<string, Shown>();

  constructor(
    private readonly makeRuler: () => DragRuler,
    private readonly store: Pick<StoreApi<ViewAtlasState>, 'getState'>,
    /**
     * Has the speed of a token read that a drag on the window has taken. The GM's own drag asks for it when it
     * starts; nothing asks for a finger's, so a token with a statblock was measured without its speed's steps.
     */
    private readonly prepare: (token: TokenEntity) => void = () => undefined,
  ) {}

  /** The drags under way: where each token was taken from, by token id. A token missing from them, or from the map, has no ruler. */
  show(starts: ReadonlyMap<string, Point>): void {
    const tokens = mapTokens(levelObjects(this.store.getState()));
    for (const [tokenId, { ruler, start }] of this.shown) {
      const now = starts.get(tokenId);
      if (now !== undefined && samePlace(now, start) && tokens[tokenId] !== undefined) continue;
      ruler.destroy();
      this.shown.delete(tokenId);
    }
    for (const [tokenId, start] of starts) {
      const token = tokens[tokenId];
      if (token === undefined) continue;
      const shown = this.shown.get(tokenId) ?? this.begin(token, start);
      if (shown.at !== null && samePlace(shown.at, token)) continue;
      shown.at = { x: token.x, y: token.y };
      shown.ruler.update(shown.at);
    }
  }

  /** Players never see the ruler of a token they do not see. */
  getPlayerViewLayers(isSeen?: (tokenId: string) => boolean): LayerVisibility[] {
    return [...this.shown.values()].flatMap(({ ruler }) => ruler.getPlayerViewLayers(isSeen));
  }

  /** Every ruler stands as at `zoom` until the returned function puts them back (`DragRuler.standFor`). */
  standFor(zoom: number): () => void {
    const restores = [...this.shown.values()].map(({ ruler }) => ruler.standFor(zoom));
    return () => restores.forEach((restore) => restore());
  }

  refreshVisibility(): void {
    for (const { ruler } of this.shown.values()) ruler.refreshVisibility();
  }

  destroy(): void {
    for (const { ruler } of this.shown.values()) ruler.destroy();
    this.shown.clear();
  }

  private begin(token: TokenEntity, start: Point): Shown {
    this.prepare(token);
    const shown: Shown = { ruler: this.makeRuler(), start: { x: start.x, y: start.y }, at: null };
    shown.ruler.begin(token.id, start);
    this.shown.set(token.id, shown);
    return shown;
  }
}
