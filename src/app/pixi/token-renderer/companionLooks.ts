import type { TokenLayer } from '../../api/apiTypes';
import { tokenLooks } from '../../api/extensionPoints';
import type { TokenEntity } from '../../types';
import type { CompanionLook, CompanionLookSource } from '../../tokenLooks/companionLook';

const MAX_LAYERS = 8;
const MIN_ART_SHARE = 0.3;

/** What other plugins draw on one token (`AtlasApi.tokens.addLook`), checked. */
export type ResolvedLook = CompanionLook;

const NO_LOOK: ResolvedLook = Object.freeze({ over: Object.freeze([]), under: Object.freeze([]), hideRing: false, artShare: null });

/** Each token's look until a plugin's answers change: a token that changed is a new object (Immer). */
let looks = new WeakMap<object, ResolvedLook>();
tokenLooks.subscribe(() => { looks = new WeakMap(); });

function readLayer(value: unknown): TokenLayer | null {
  if (typeof value !== 'object' || value === null) return null;
  const image: unknown = Reflect.get(value, 'image');
  const span: unknown = Reflect.get(value, 'span');
  if (typeof image !== 'string' || image === '' || typeof span !== 'number' || !Number.isFinite(span) || span <= 0) return null;
  return { image, span, of: Reflect.get(value, 'of') === 'art' ? 'art' : 'ring', tint: Reflect.get(value, 'tint') === true, under: Reflect.get(value, 'under') === true };
}

function askLooks(token: Partial<TokenEntity>): ResolvedLook {
  const over: TokenLayer[] = [];
  const under: TokenLayer[] = [];
  let hideRing = false;
  let artShare: number | null = null;
  const copy: Readonly<Record<string, unknown>> = Object.freeze({ ...token });
  for (const source of tokenLooks.list()) {
    try {
      const look: unknown = source(copy);
      if (typeof look !== 'object' || look === null) continue;
      const layers: unknown = Reflect.get(look, 'layers');
      if (Array.isArray(layers)) {
        for (const each of layers.slice(0, MAX_LAYERS)) {
          const layer = readLayer(each);
          if (layer) (layer.under ? under : over).push(layer);
        }
      }
      hideRing ||= Reflect.get(look, 'hideRing') === true;
      const share: unknown = Reflect.get(look, 'artShare');
      if (typeof share === 'number' && Number.isFinite(share)) artShare = Math.min(1, Math.max(MIN_ART_SHARE, share));
    } catch (error: unknown) {
      console.error('[TokenOverlays] A plugin failed to say how a token looks:', error);
    }
  }
  return { over, under, hideRing, artShare };
}

/** Every plugin's answer for `token`; a source that throws or answers nonsense adds nothing. */
export function tokenLookOf(token: Partial<TokenEntity> | undefined): ResolvedLook {
  if (!token || tokenLooks.list().length === 0) return NO_LOOK;
  let look = looks.get(token);
  if (!look) {
    look = askLooks(token);
    looks.set(token, look);
  }
  return look;
}

/** A ring colour as a tint, white for one that is none. */
export function companionTint(ringColor: string | undefined): number {
  const parsed = Number.parseInt((ringColor || '#ffffff').replace('#', ''), 16);
  return Number.isFinite(parsed) ? parsed : 0xffffff;
}

/**
 * What portraits ask (`installCompanionLooks`): every plugin's answer for a token by what its portrait knows of it;
 * undefined where none draws anything.
 */
export const portraitCompanionLooks: CompanionLookSource = {
  lookOf: ({ id, imagePath, ringColor, showRing }) => {
    const look = tokenLookOf({ ...(id === undefined ? {} : { id }), imagePath, ...(ringColor === undefined ? {} : { ringColor }), ...(showRing === undefined ? {} : { showRing }) });
    return look.over.length > 0 || look.under.length > 0 || look.hideRing || look.artShare !== null ? look : undefined;
  },
  subscribe: tokenLooks.subscribe,
  version: tokenLooks.version,
};
