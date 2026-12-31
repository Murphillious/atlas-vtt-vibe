// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fromWorld, toWorld } from '../../../src/app/playerMoves/windowPoint';
import { tableControlsStore } from '../../../src/app/stores/tableControlsStore';
import { installPointerEvents } from '../../helpers/pointerEvents';
import { drag, endRigs, rig, steps, type Rig } from './windowRig';

/** A place of the map from the middle of the picture the rig shows, as a stream's finger is handed to the mover. */
const at = (r: Rig, x: number, y: number): { x: number; y: number } => {
  if (!r.frame) throw new Error('the rig shows no picture');
  return fromWorld({ x, y }, r.frame);
};
const FINGER = 1_000_001;

describe('Atlas Vibe\'s table on the player window\'s one mover', () => {
  beforeEach(() => {
    installPointerEvents();
    tableControlsStore.setState({ paused: false });
  });
  afterEach(() => {
    endRigs();
    tableControlsStore.setState({ paused: false });
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('names a place of the map from the picture\'s middle, and back', () => {
    const frame = { centerX: 300, centerY: 200, scale: 2 };
    expect(fromWorld({ x: 350, y: 150 }, frame)).toEqual({ x: 100, y: -100 });
    expect(toWorld(fromWorld({ x: 350, y: 150 }, frame), frame)).toEqual({ x: 350, y: 150 });
  });

  it('moves a token for a finger that is no pointer of the window, as one step the GM can undo', () => {
    const r = rig();
    expect(r.moves.takes(at(r, 105, 105), false)).toBe(true);
    expect(r.moves.takes(at(r, 900, 700), false)).toBe(false);
    expect(r.moves.press(FINGER, at(r, 900, 700), false)).toBe(false);
    expect(r.moves.press(FINGER, at(r, 105, 105), false)).toBe(true);
    r.moves.moveTo(FINGER, at(r, 250, 200));
    r.moves.moveTo(FINGER, at(r, 400, 300));
    expect(r.place('ogre')).toEqual([400, 300]);
    r.moves.lift(FINGER, at(r, 385, 315));
    expect(r.place('ogre')).toEqual([385, 315]);
    expect(steps(r)).toBe(1);
    expect(r.table.store.getState().heldTokens).toEqual({});
  });

  it('puts the token back for a finger that is lost, and takes none while the GM has not allowed it', () => {
    const r = rig();
    expect(r.moves.press(FINGER, at(r, 105, 105), false)).toBe(true);
    r.moves.moveTo(FINGER, at(r, 250, 200));
    r.moves.moveTo(FINGER, at(r, 400, 300));
    r.moves.cancel(FINGER);
    expect(r.place('ogre')).toEqual([105, 105]);
    expect(steps(r)).toBe(0);
    // A finger that holds nothing moves nothing
    r.moves.moveTo(FINGER, at(r, 500, 500));
    r.moves.lift(FINGER, at(r, 500, 500));
    expect(r.place('ogre')).toEqual([105, 105]);

    r.settings.set('localPlayerView', { playersMoveTokens: false });
    expect(r.moves.takes(at(r, 105, 105), false)).toBe(false);
    expect(r.moves.press(FINGER, at(r, 105, 105), false)).toBe(false);
  });

  it('takes no token while players see no live picture', () => {
    const r = rig();
    const place = at(r, 105, 105);
    r.frame = null;
    expect(r.moves.takes(place, false)).toBe(false);
    expect(r.moves.press(FINGER, place, false)).toBe(false);
  });

  it('lets the table move every token players see only where the GM says so, and never a hidden or unseen one', () => {
    const r = rig();
    drag(r, [525, 105], [525, 385]);
    expect(r.place('wolf')).toEqual([525, 105]);

    r.settings.set('localPlayerView', { touchMovesTokens: true });
    drag(r, [525, 105], [525, 385]);
    expect(r.place('wolf')).toEqual([525, 385]);
    // The party's tokens move as before
    drag(r, [105, 105], [385, 315]);
    expect(r.place('ogre')).toEqual([385, 315]);

    r.unseen.add('wolf');
    drag(r, [525, 385], [525, 105]);
    expect(r.place('wolf')).toEqual([525, 385]);
    r.unseen.delete('wolf');
    r.edit((draft) => { draft.objects.tokens.wolf!.isHidden = true; });
    drag(r, [525, 385], [525, 105]);
    expect(r.place('wolf')).toEqual([525, 385]);
  });
});
