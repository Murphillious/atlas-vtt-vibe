import { useMemo, useSyncExternalStore } from 'react';
import { getTokenRingOuterDiameter } from '../pixi/token-renderer/tokenRingMetrics';

/** One picture another plugin draws on a token (the plugin API's `TokenLayer`). */
export interface CompanionLayer {
  readonly image: string;
  readonly span: number;
  readonly of?: 'ring' | 'art';
  readonly tint?: boolean;
  readonly under?: boolean;
}

/** What other plugins draw on one token (`AtlasApi.tokens.addLook`), checked: on the map and on its portraits. */
export interface CompanionLook {
  readonly over: readonly CompanionLayer[];
  readonly under: readonly CompanionLayer[];
  readonly hideRing: boolean;
  /** How much of the ring's diameter framed art fills; null where no plugin said. */
  readonly artShare: number | null;
}

/** What a portrait knows of the token it shows: its art, and its id where it stands for one token on the map. */
export interface PortraitToken {
  readonly id?: string | undefined;
  readonly imagePath: string;
  readonly ringColor?: string | undefined;
  readonly showRing?: boolean | undefined;
}

/** Who answers what other plugins draw on a portrait's token, and tells when the answers change. */
export interface CompanionLookSource {
  readonly lookOf: (token: PortraitToken) => CompanionLook | undefined;
  readonly subscribe: (listener: () => void) => () => void;
  readonly version: () => number;
}

/** Where no plugin can add a look (a player's page, a device): nothing is drawn. */
const NONE: CompanionLookSource = { lookOf: () => undefined, subscribe: () => () => undefined, version: () => 0 };
let installed = NONE;

/** Makes `source` the one portraits ask until the returned function takes it away. Atlas installs its plugin API's. */
export function installCompanionLooks(source: CompanionLookSource): () => void {
  installed = source;
  return () => {
    if (installed === source) installed = NONE;
  };
}

/** What other plugins draw on `token`, for its portrait; undefined where none draws anything. */
export function companionLookOf(token: PortraitToken): CompanionLook | undefined {
  return installed.lookOf(token);
}

/** `companionLookOf` for a component, asked again when a plugin's answers change; `null` is a portrait of no token. */
export function useCompanionLook(token: PortraitToken | null): CompanionLook | undefined {
  const source = installed;
  const version = useSyncExternalStore(source.subscribe, source.version);
  const id = token?.id;
  const imagePath = token?.imagePath;
  const ringColor = token?.ringColor;
  const showRing = token?.showRing;
  return useMemo(() => {
    // Asked again when the plugins' answers changed.
    void version;
    return imagePath ? source.lookOf({ id, imagePath, ringColor, showRing }) : undefined;
  }, [source, version, id, imagePath, ringColor, showRing]);
}

/** The share of the portrait framed art fills inside Atlas' ring (`.atlas-token-image-wrapper`): the canvas' 70 in 78, rounded. */
const FRAMED_ART_SHARE = 0.9;

/** How much of the portrait's width the art fills: the portrait is as wide as the token's ring. */
export function portraitArtShare(look: CompanionLook | undefined, framed: boolean): number {
  if (!framed) return 1;
  return look?.artShare ?? FRAMED_ART_SHARE;
}

/** A layer's width in percent of the portrait. */
export function portraitLayerWidth(layer: CompanionLayer, look: CompanionLook | undefined, framed: boolean): number {
  return layer.span * (layer.of === 'art' ? portraitArtShare(look, framed) : 1) * 100;
}

/** The inset that leaves framed art the share of the ring a companion named; undefined where none did. */
export function companionArtInset(look: CompanionLook | undefined, framed: boolean): string | undefined {
  return framed && look && look.artShare !== null ? `${(1 - look.artShare) * 50}%` : undefined;
}

/** `image` as a CSS `url()`. */
export function companionImageUrl(image: string): string {
  return `url("${image.replace(/["\\\n]/g, (char) => `\\${char === '\n' ? 'a ' : char}`)}")`;
}

/**
 * The footprint a ringed token's look is laid out on (`layOutLook`) where its art fills `share` of its ring's
 * diameter: the art's disc takes that share, never more than the ring's own width, and the inset what is left to the
 * ring's outer edge, so the ring lies where it lay. Without a share, the footprint as the grid gives it.
 */
export function sharedFootprint(diameter: number, inset: number, ringScale: number, share: number | null | undefined): { diameter: number; inset: number } {
  if (share === null || share === undefined) return { diameter, inset };
  const outer = getTokenRingOuterDiameter(diameter, inset);
  const disc = Math.min(outer, outer * ringScale * share);
  // Never 0: a footprint without an inset is read as a portrait's, and one below 0 as the usual stroke.
  return { diameter: disc, inset: Math.max((outer - disc) / 2, 1e-6) };
}
