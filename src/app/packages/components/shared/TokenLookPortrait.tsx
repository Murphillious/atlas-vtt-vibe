import React from 'react';
import type { LookSubject } from '../../../tokenLooks/lookSource';
import { useTokenLook } from '../../../tokenLooks/useTokenLook';
import { useCompanionLook } from '../../../tokenLooks/companionLook';
import { TokenPortrait, type TokenPortraitProps } from './TokenPortrait';

/**
 * A `TokenPortrait` of `token` wearing the look it shows now (`useTokenLook`), and the next one when it changes, with
 * what other plugins draw on the token (`AtlasApi.tokens.addLook`): asked by its id where it stands for one token on
 * the map, its art, its ring colour and whether it wears a ring.
 */
export function TokenLookPortrait({ token, ...props }: Omit<TokenPortraitProps, 'look' | 'companion'> & { token: LookSubject }): React.JSX.Element {
  const look = useTokenLook(token);
  const companion = useCompanionLook(token.imagePath ? { id: token.id, imagePath: token.imagePath, ringColor: token.ringColor, showRing: look.shown.ring !== null } : null);
  return <TokenPortrait {...props} look={look} companion={companion} />;
}
