import type { MoveState, MoveStore } from '../online/gm/playerMoves';
import type { PixiRendererOrchestrator } from '../PixiRendererOrchestrator';
import type { ViewAtlasState } from '../storeFactory';
import type { PlayerFrameSource } from './PlayerFrameMirror';

/** The view store of the scene the player window shows, written as the GM writes it. */
export interface TableStore extends MoveStore {
  getState(): MoveState & ViewAtlasState;
  subscribe(listener: (state: MoveState & ViewAtlasState) => void): () => void;
}

/**
 * Whether a view's store can be written as the table writes it. Atlas's view stores take a recipe
 * (their immer middleware), which their declared type leaves out, so it is asked of the store itself.
 */
export function isTableStore(value: unknown): value is TableStore {
  return (typeof value === 'object' || typeof value === 'function') && value !== null
    && 'getState' in value && typeof value.getState === 'function'
    && 'setState' in value && typeof value.setState === 'function'
    && 'subscribe' in value && typeof value.subscribe === 'function';
}

/** What drawing and tapping on the players' picture read and write of a view that draws through `renderer`: its store where the table can write it, its pins, the lines under way and the map's size. */
export function tableSources(store: unknown, renderer: PixiRendererOrchestrator): Pick<PlayerFrameSource, 'tableStore' | 'playerPinAt' | 'showTableStrokes' | 'getMapSize'> {
  return {
    ...(isTableStore(store) ? { tableStore: store } : {}),
    playerPinAt: (worldX, worldY, reach) => renderer.playerPinAt(worldX, worldY, reach),
    showTableStrokes: (strokes) => renderer.showTableStrokes(strokes),
    getMapSize: () => renderer.mapSize(),
  };
}
