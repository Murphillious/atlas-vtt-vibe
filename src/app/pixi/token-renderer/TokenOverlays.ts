import { Container, Sprite } from 'pixi.js';
import type { TokenLayer, TokenOverlay } from '../../api/apiTypes';
import { tokenLooks, tokenOverlays } from '../../api/extensionPoints';
import type { TokenEntity } from '../../types';
import { destroyTree } from '../utils/destroyTree';
import { companionTint, tokenLookOf } from './companionLooks';
import { LOOK_FRONT_LABEL, RING_PART_LABEL } from './look/lookParts';
import { holdPicture, type PictureHold } from './look/lookPictures';
import { footprintRingOf, setTokenArtShare } from './tokenArtwork';
import { getTokenRingOuterDiameter } from './tokenRingMetrics';
import type { TokenGroupContainer } from './types';

export const OVERLAYS_LABEL = 'tokenOverlays';
/** What other plugins draw on one token (`AtlasApi.tokens.addLook`): over its ring, and under its look. Both grey with a downed token. */
export const LOOK_LABEL = 'tokenLook';
export const LOOK_UNDER_LABEL = 'tokenLookUnder';
/** Inside a layer: the pictures sized by the art's disc, not by the ring. */
const ART_UNIT_LABEL = 'artUnit';
/** Above the art, ring and glass, below the downed skull and the hidden-token marker. */
const OVERLAYS_Z_INDEX = 4;
/** Over the token's look in front of its glass (2), under the overlays every token wears. */
const LOOK_Z_INDEX = 2.5;
/** Under the token's look behind its glass (0): its effects behind, background and art. */
const LOOK_UNDER_Z_INDEX = -1;

/** What a companion's layer is turned and sized by: the token's art, or what stands for it. */
export interface LookArt {
  readonly rotation: number;
  readonly width: number;
}

/**
 * The pictures other plugins draw on tokens: over every token (`AtlasApi.tokens.addOverlay`), and on single tokens
 * (`AtlasApi.tokens.addLook`). Layers of the token's group, scaled by the ring and turned with the art as the ring
 * is (`SpriteFactory.updateTokenRotation`), so they move, hide and go with their token, in the player window too.
 * Each layer holds the pictures it shows (`holdPicture`), loaded once and shared with every token and ring that shows
 * them, until it is destroyed.
 */
export class TokenOverlays {
  /** What each layer was built from, once every picture of it had loaded. */
  private readonly built = new WeakMap<Container, unknown>();
  /** The token each group's layers were last drawn for: a group's `tokenData` can be a change behind. */
  private readonly drawnFor = new WeakMap<Container, TokenEntity>();
  /** The loads this renderer waits for, so it redraws once per picture, not once per token. */
  private readonly awaiting = new WeakSet<Promise<void>>();

  /** `redrawAll` must update every token and draw a frame: a picture arriving after its tokens is invisible to the render scheduler. */
  constructor(private readonly redrawAll: () => void) {}

  /** Gives `tokenGroup` the layers of what plugins draw on `token` now, and takes off those nothing draws on. */
  public update(tokenGroup: TokenGroupContainer, token: TokenEntity = tokenGroup.tokenData): void {
    this.drawnFor.set(tokenGroup, token);
    const overlays = tokenOverlays.list();
    this.sync(tokenGroup, OVERLAYS_LABEL, OVERLAYS_Z_INDEX, overlays, overlays, 0xffffff);
    this.syncLook(tokenGroup, token);
    setTokenArtShare(tokenGroup, tokenLookOf(token).artShare);
    this.refresh(tokenGroup);
  }

  /**
   * A token drawn apart from the map's own (one seen from the level above) wears its look too: `group` holds the
   * token, turned and as wide as `art` says, and its ring is `diameter` wide.
   */
  public drawLook(group: Container, token: TokenEntity, art: LookArt, diameter: number): void {
    this.syncLook(group, token);
    this.fit(group, art, diameter);
  }

  private syncLook(group: Container, token: TokenEntity): void {
    const look = tokenLookOf(token);
    const tint = companionTint(token.ringColor);
    this.sync(group, LOOK_LABEL, LOOK_Z_INDEX, look.over, JSON.stringify([look.over, tint]), tint);
    this.sync(group, LOOK_UNDER_LABEL, LOOK_UNDER_Z_INDEX, look.under, JSON.stringify([look.under, tint]), tint);
  }

  /** One layer of pictures, built anew when `key` is not what it was built from. */
  private sync(group: Container, label: string, zIndex: number, pictures: readonly (TokenOverlay & Pick<TokenLayer, 'of' | 'tint'>)[], key: unknown, tint: number): void {
    const existing = group.getChildByLabel(label);
    if (existing && this.built.get(existing) === key) return;
    // Built before the old layer goes, so a picture both show stays loaded.
    const layer = pictures.length > 0 ? this.layerOf(label, zIndex, pictures, key, tint) : null;
    if (existing) destroyTree(existing);
    if (!layer) return;
    group.addChild(layer);
    group.sortChildren();
  }

  private layerOf(label: string, zIndex: number, pictures: readonly (TokenOverlay & Pick<TokenLayer, 'of' | 'tint'>)[], key: unknown, tint: number): Container {
    const layer = new Container({ label, zIndex, eventMode: 'none' });
    const artUnit = new Container({ label: ART_UNIT_LABEL });
    const holds = pictures.map((picture) => holdPicture(picture.image));
    layer.once('destroyed', () => { for (const hold of holds) hold.release(); });
    let complete = true;
    pictures.forEach((picture, index) => {
      const hold = holds[index]!;
      // A picture that failed stays out.
      if (hold.failed) return;
      if (!hold.texture) {
        complete = false;
        this.await(hold);
        return;
      }
      // Sized for a ring, or an art disc, one unit across; `fit` scales it to the token's.
      const sprite = new Sprite({ texture: hold.texture, anchor: 0.5, scale: picture.span / hold.texture.width });
      if (picture.tint) sprite.tint = tint;
      (picture.of === 'art' ? artUnit : layer).addChild(sprite);
    });
    if (artUnit.children.length > 0) layer.addChild(artUnit);
    else artUnit.destroy();
    if (complete) this.built.set(layer, key);
    return layer;
  }

  private await(hold: PictureHold): void {
    if (this.awaiting.has(hold.settled)) return;
    this.awaiting.add(hold.settled);
    void hold.settled.then(() => this.redrawAll());
  }

  /** Sizes and turns the layers again with the ring, after the look was drawn anew, and leaves out a ring a plugin draws itself. */
  public refresh(tokenGroup: TokenGroupContainer): void {
    hideCompanionRing(tokenGroup, tokenLookOf(this.drawnFor.get(tokenGroup) ?? tokenGroup.tokenData).hideRing);
    this.fit(tokenGroup, tokenGroup.getChildByLabel('tokenSprite'), ringDiameter(tokenGroup));
  }

  private fit(group: Container, art: LookArt | null, diameter: number): void {
    for (const label of [OVERLAYS_LABEL, LOOK_LABEL, LOOK_UNDER_LABEL]) {
      const layer = group.getChildByLabel(label);
      if (!layer) continue;
      layer.scale.set(diameter);
      layer.rotation = art?.rotation ?? 0;
      // Framed art's sprite is as wide as its disc (`syncTokenArtwork`).
      const artUnit = layer.getChildByLabel(ART_UNIT_LABEL);
      if (artUnit && art && art.width > 0 && diameter > 0) artUnit.scale.set(art.width / diameter);
    }
  }
}

/** Shows the ring a token's look drew in `group` (`TokenLookDrawing`), or leaves it out where a plugin draws the ring itself. */
export function hideCompanionRing(group: Container, hidden: boolean): void {
  const ring = group.getChildByLabel(LOOK_FRONT_LABEL)?.getChildByLabel(RING_PART_LABEL);
  if (ring) ring.visible = !hidden;
}

/** The looks for a view's tokens seen from the level above (`BelowTokens`); `redraw` is called when a plugin changed them or a picture arrived. */
export function belowLooks(redraw: () => void): { draw: TokenOverlays['drawLook']; artShare: (token: TokenEntity) => number | null; destroy: () => void } {
  const overlays = new TokenOverlays(redraw);
  const stop = tokenLooks.subscribe(redraw);
  return {
    draw: (group, token, art, diameter) => {
      hideCompanionRing(group, tokenLookOf(token).hideRing);
      overlays.drawLook(group, token, art, diameter);
    },
    artShare: (token) => tokenLookOf(token).artShare,
    destroy: stop,
  };
}

/** The ring's outer diameter on the footprint, or where it would be on a token without one. */
function ringDiameter(tokenGroup: TokenGroupContainer): number {
  return footprintRingOf(tokenGroup) ?? getTokenRingOuterDiameter(tokenGroup.tokenSize, tokenGroup.strokeWidth);
}
