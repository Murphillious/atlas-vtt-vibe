import type { Remove } from './apiTypes';

/** A picture Atlas draws on one token, turned with the token's art. */
export interface TokenLayer {
  /** The picture's URL; a data URL keeps it offline. */
  readonly image: string;
  /** The picture's width in diameters of what `of` names: 1 fits it, more reaches past it. */
  readonly span: number;
  /** What sizes the picture: the token's ring (the default), or the disc its art fills. */
  readonly of?: 'ring' | 'art';
  /** True draws the picture in the token's ring colour, as Atlas tints its own ring: a white picture takes the colour whole. */
  readonly tint?: boolean;
  /** True draws the picture under the token's art; otherwise it lies over the ring. */
  readonly under?: boolean;
}

/** What a companion draws on one token. */
export interface TokenLook {
  /** Drawn in this order, the last on top; at most eight are drawn. */
  readonly layers: readonly TokenLayer[];
  /** True leaves out Atlas' own ring, for a companion that draws the token's ring itself. */
  readonly hideRing?: boolean;
  /**
   * How much of the ring's diameter the token's framed art fills, from 0.3 to 1, for a companion whose own ring is
   * wider or narrower than Atlas'. Unset, the art fills the disc inside Atlas' ring.
   */
  readonly artShare?: number;
}

/**
 * Says what to draw on `token`, or nothing for a token the companion leaves alone. `token` is a frozen copy of
 * the token as the map stores it, a companion's own fields on it included; its fields are Atlas' own and may
 * change while the API is 0.x. Atlas asks whenever it draws the token anew, a token being dragged included:
 * answer at once, from what is already at hand.
 *
 * Atlas also asks for a token's portrait away from the map (a roll, a statblock, the turn banner). A portrait
 * knows less than the map: `token` then holds only `imagePath`, `ringColor` and `showRing`, and `id` where the
 * portrait stands for one token on the map in front. A source that answers by those fields frames the token
 * alike everywhere; in a portrait nothing turns, and `span` past 1 may be cut off by what surrounds it.
 */
export type TokenLookSource = (token: Readonly<Record<string, unknown>>) => TokenLook | null | undefined;

/** A companion's hold on the look it added. */
export interface TokenLooks {
  /** Takes the look off every token. */
  readonly remove: Remove;
  /** Has Atlas ask again for every token, after what the source answers changed. */
  readonly refresh: () => void;
}
