import { isPrimaryPress } from '../pixi/utils/pointerButtons';
import { DEFAULT_TURN_OPTIONS } from '../initiative/turnOptions';
import type { PlayerOverlay } from '../services/PlayerSceneOverlay';
import type { SettingsService } from '../services/SettingsService';
import { playerWindowStore } from '../stores/playerWindowStore';
import { levelObjects } from '../levels/levelObjects';
import { mapTokens } from '../tokens/offMap';
import { bindScene, type BoundScene } from './boundScene';
import { MoveNote } from './MoveNote';
import { moveRefusal, WINDOW_SCENE, type MoveRules } from './moveScene';
import { tokenUnder } from './tokenUnder';
import { fromPictureCentre, toWorld, type Point } from './windowPoint';
import type { Finger, MoveWindow } from './moveWindow';

export type { MoveWindow } from './moveWindow';

/** On the player window's body while tokens can be moved on it: its picture then takes presses instead of moving the window. */
const MOVES_CLASS = 'atlas-player-window--moves';
/** With it while the window is in full screen, which has no title bar to move it by. */
const FULL_SCREEN_CLASS = 'atlas-player-window--full-screen';
/** While the mouse is over a token it can take, and while it drags one. */
const OVER_CLASS = 'atlas-player-window--over-token';
const DRAG_CLASS = 'atlas-player-window--drags-token';
/** How far a press moves before it drags its token, in CSS pixels: a finger that only taps moves nothing. */
const DRAG_SLOP = { mouse: 3, touch: 8 };
/** How far beside a token a finger still takes it, in CSS pixels. */
const FINGER_SLACK = 14;

/**
 * Moves the party's tokens on the player window, by touch and by mouse, while the GM allows it
 * (`playersMoveTokens`). Every pointer moves a token of its own, so a table moves several at once; two
 * fingers never zoom. The drags are online players' own (`PlayerDrags`): the same checks and walls, live
 * on the GM's map, one undo step, and the GM's own hand on a token wins. The drags know who holds a token,
 * and a finger that lost its token takes nothing until it presses again. Only tokens the party may move
 * and players see are found; a press on anything else does nothing, so it tells nobody what lies there.
 */
export class PlayerTokenMoves implements PlayerOverlay {
  private layer: HTMLElement | null = null;
  /** What hears the presses: the window's content, the picture and what lies over it. */
  private surface: HTMLElement | null = null;
  private readonly listening = new AbortController();
  private note: MoveNote | null = null;
  private readonly fingers = new Map<number, Finger>();
  private presses = 0;
  /** The presented scene and its drags. */
  private bound: BoundScene | null = null;
  private readonly stopFollowing: ReadonlyArray<() => void>;

  constructor(private readonly settings: SettingsService, private readonly window: MoveWindow) {
    this.stopFollowing = [settings.onChange(() => this.applySwitch()), playerWindowStore.subscribe(() => this.applySwitch())];
  }

  mount(parent: HTMLElement): void {
    this.layer = parent;
    this.note = new MoveNote(parent);
    const surface = parent.parentElement ?? parent;
    this.surface = surface;
    const { signal } = this.listening;
    surface.addEventListener('pointerdown', this.onDown, { signal });
    surface.addEventListener('pointermove', this.onMove, { signal });
    surface.addEventListener('pointerup', this.onUp, { signal });
    surface.addEventListener('pointercancel', this.onCancel, { signal });
    surface.addEventListener('lostpointercapture', this.onLost, { signal });
    parent.win.addEventListener('blur', this.onBlur, { signal });
    this.applySwitch();
  }

  present(): void {
    this.releaseSource();
    const scene = this.window.scene();
    if (!scene) return;
    this.bound = bindScene(scene, () => this.rules(), () => this.allowed());
  }

  releaseSource(): void {
    this.letGo();
    if (!this.bound) return;
    this.bound.unbind();
    this.bound = null;
  }

  /** The GM goes to another scene. */
  hold(): void {
    this.letGo();
  }

  /** Every finger lets go of its token, all at once: each is put down where it is. */
  letGo(): void {
    const movers = [...this.fingers.values()].flatMap(({ mover, grip }) => (grip === null ? [] : [mover]));
    this.fingers.clear();
    this.bound?.drags.playerLeft(...movers);
    this.clearCursor();
  }

  destroy(): void {
    this.releaseSource();
    this.stopFollowing.forEach((stop) => stop());
    this.note?.clear();
    this.listening.abort();
    this.layer?.doc.body.classList.remove(MOVES_CLASS, FULL_SCREEN_CLASS, OVER_CLASS, DRAG_CLASS);
    this.layer = null;
    this.surface = null;
  }

  private allowed(): boolean {
    return this.settings.get('localPlayerView').playersMoveTokens === true;
  }

  private rules(): MoveRules {
    const { movesOnTurn } = this.settings.get('initiativeTurnOptions') ?? DEFAULT_TURN_OPTIONS;
    const { limitMoves, touchMovesTokens } = this.settings.get('localPlayerView');
    return { movesOnTurn, limitMoves: limitMoves === true, everyToken: touchMovesTokens === true };
  }

  private applySwitch(): void {
    const allowed = this.allowed();
    if (!allowed) this.letGo();
    this.bound?.prepare();
    const body = this.layer?.doc.body;
    body?.classList.toggle(MOVES_CLASS, allowed);
    body?.classList.toggle(FULL_SCREEN_CLASS, playerWindowStore.getState().fullScreen);
  }

  /** Where an event lies from the middle of the players' picture; null on something that stands over the map. */
  private pressAt(event: PointerEvent): Point | null {
    const layer = this.layer;
    const target = event.target;
    if (!layer || !(target === layer || target === this.surface || (target as Element | null)?.id === 'atlas-player-canvas')) return null;
    return this.placeOf(event, layer);
  }

  private placeOf(event: PointerEvent, layer: HTMLElement): Point {
    const { innerWidth, innerHeight } = layer.win;
    return fromPictureCentre({ x: event.clientX, y: event.clientY }, { width: innerWidth, height: innerHeight }, this.window.rotation());
  }

  /** The token a press at `at` takes, and where its middle lies from it. */
  private find(at: Point, touch: boolean): { readonly tokenId: string; readonly grip: Point } | null {
    const frame = this.window.frame();
    const scene = this.bound?.scene;
    if (!frame || !scene) return null;
    const world = toWorld(at, frame);
    const tokens = mapTokens(levelObjects(scene.store.getState()));
    const tokenId = tokenUnder(world, tokens, scene.movable(this.rules().everyToken), scene.cell(), touch ? FINGER_SLACK / frame.scale : 0);
    const token = tokenId === null ? undefined : tokens[tokenId];
    return tokenId === null || !token ? null : { tokenId, grip: { x: token.x - world.x, y: token.y - world.y } };
  }

  private readonly onDown = (event: PointerEvent): void => {
    const at = isPrimaryPress(event) && this.allowed() ? this.pressAt(event) : null;
    if (!at || !this.press(event.pointerId, at, event.pointerType === 'mouse')) return;
    // The drag goes on over the lists and beyond the window's edge
    this.surface?.setPointerCapture(event.pointerId);
    this.markPointer(event);
  };

  /** Whether a press at `at` would take a token. */
  takes(at: Point, mouse: boolean): boolean {
    return this.allowed() && this.find(at, !mouse) !== null;
  }

  /**
   * A press at `at`, from the picture's middle, that is no pointer event of the window (a finger on a stream of the
   * picture) or is one: true where it took a token. `moveTo`, `lift` and `cancel` are what becomes of it.
   */
  press(pointerId: number, at: Point, mouse: boolean): boolean {
    const found = this.allowed() ? this.find(at, !mouse) : null;
    if (!found || !this.bound || this.fingers.has(pointerId)) return false;
    const { scene, drags } = this.bound;
    // Whoever drags tokens now, the GM or an online player, has them until they let go
    if (drags.gmHolds(scene.store.getState()) || [...this.fingers.values()].some(({ tokenId }) => tokenId === found.tokenId)) return false;
    // Every press is a mover of its own, so what the drags keep of one never holds for the next
    const mover = `${WINDOW_SCENE}:${++this.presses}`;
    const finger: Finger = { mover, tokenId: found.tokenId, from: at, mouse, grip: null };
    if (this.refused(finger, at)) return false;
    this.bound.prepare();
    this.note?.clear();
    this.fingers.set(pointerId, finger);
    return true;
  }

  private readonly onMove = (event: PointerEvent): void => {
    if (this.layer && this.fingers.has(event.pointerId)) this.moveTo(event.pointerId, this.placeOf(event, this.layer));
    this.markPointer(event);
  };

  moveTo(pointerId: number, at: Point): void {
    const finger = this.fingers.get(pointerId);
    if (finger) this.drag(pointerId, finger, at);
  }

  /** The finger is at `at` now: its token goes along, from when the finger has moved far enough. */
  private drag(pointerId: number, finger: Finger, at: Point): void {
    if (!this.bound) return;
    const { drags, scene } = this.bound;
    const holds = (): boolean => drags.draggerOf(finger.tokenId) === finger.mover;
    const dragging = finger.grip !== null;
    if (dragging && !holds()) return this.lose(pointerId, finger, at);
    if (!dragging && Math.hypot(at.x - finger.from.x, at.y - finger.from.y) < DRAG_SLOP[finger.mouse ? 'mouse' : 'touch']) return;
    // The token may have gone from under a finger that rested on it, by another's hand or with the picture
    const found = dragging ? null : this.find(finger.from, !finger.mouse);
    if (!dragging && (found?.tokenId !== finger.tokenId || drags.gmHolds(scene.store.getState()))) return this.lose(pointerId, finger, at);
    const grip = finger.grip ?? found?.grip;
    const place = grip && this.tokenPlace(grip, at);
    if (!grip || !place) return;
    drags.receive(finger.mover, { t: 'drag', scene: WINDOW_SCENE, id: finger.tokenId, ...place });
    // A place off the map begins nothing: the finger still rests on its token. A rule that refuses the move takes it
    if (holds()) finger.grip = grip;
    else if (dragging) this.lose(pointerId, finger, at);
    else if (this.refused(finger, at)) this.fingers.delete(pointerId);
  }

  /** The finger no longer has its token: it moves nothing until it presses again, and says so where a rule took it. */
  private lose(pointerId: number, finger: Finger, at: Point): void {
    this.fingers.delete(pointerId);
    this.refused(finger, at);
  }

  private readonly onUp = (event: PointerEvent): void => {
    const finger = this.take(event.pointerId);
    this.markPointer(event);
    if (finger && this.layer) this.putAt(finger, this.placeOf(event, this.layer));
  };

  lift(pointerId: number, at: Point): void {
    const finger = this.take(pointerId);
    if (finger) this.putAt(finger, at);
  }

  private putAt(finger: Finger, at: Point): void {
    if (!finger.grip || !this.bound) return;
    const place = this.tokenPlace(finger.grip, at);
    if (!place) {
      this.bound.drags.playerLeft(finger.mover);
      return;
    }
    const reason = this.bound.drags.drop(finger.mover, WINDOW_SCENE, [{ id: finger.tokenId, ...place }]).get(finger.tokenId)?.reason;
    if (reason !== undefined) this.note?.show(reason, at);
  }

  private readonly onCancel = (event: PointerEvent): void => this.cancel(event.pointerId);

  cancel(pointerId: number): void {
    const finger = this.take(pointerId);
    if (finger?.mouse) this.clearCursor();
    if (finger?.grip) this.bound?.drags.cancel(finger.mover, { t: 'drag-cancel', scene: WINDOW_SCENE, id: finger.tokenId });
  }

  /** The browser took the pointer away without its release. A touch leaves what it pressed for `surface` first, which ends nothing. */
  private readonly onLost = (event: PointerEvent): void => {
    if (event.target === this.surface) this.putDown(event.pointerId);
  };

  /** The mouse went to another window, and its release may never come here. Fingers on a touch table stay: the GM works on elsewhere. */
  private readonly onBlur = (): void => {
    for (const [pointerId, { mouse }] of [...this.fingers]) if (mouse) this.putDown(pointerId);
  };

  /** Where a finger at `at` has its token; null while players see no live picture. */
  private tokenPlace(grip: Point, at: Point): Point | null {
    const frame = this.window.frame();
    if (!frame) return null;
    const { x, y } = toWorld(at, frame);
    return { x: x + grip.x, y: y + grip.y };
  }

  /** Whether the finger may not move its token now; says why at `at`, where that is the turn or the pause. */
  private refused({ mover, tokenId }: Pick<Finger, 'mover' | 'tokenId'>, at: Point): boolean {
    const refusal = this.bound && moveRefusal(this.bound.scene, mover, tokenId, this.rules());
    if (refusal === 'turn' || refusal === 'paused') this.note?.show(refusal, at);
    return refusal !== null;
  }

  private take(pointerId: number): Finger | undefined {
    const finger = this.fingers.get(pointerId);
    this.fingers.delete(pointerId);
    return finger;
  }

  /** A finger lets go: its token is put down where it is, as a drop puts it down. */
  private putDown(pointerId: number): void {
    const finger = this.take(pointerId);
    if (finger?.mouse) this.clearCursor();
    if (finger?.grip) this.bound?.drags.playerLeft(finger.mover);
  }

  private clearCursor(): void {
    this.layer?.doc.body.classList.remove(OVER_CLASS, DRAG_CLASS);
  }

  /** The mouse shows whether it can take the token it is over, and that it holds one. */
  private markPointer(event: PointerEvent): void {
    const body = this.layer?.doc.body;
    if (!body || event.pointerType !== 'mouse' || !this.allowed()) return;
    const drags = this.fingers.has(event.pointerId);
    const at = drags ? null : this.pressAt(event);
    body.classList.toggle(DRAG_CLASS, drags);
    body.classList.toggle(OVER_CLASS, at !== null && this.find(at, false) !== null);
  }
}
