import React from 'react';
import { drawPortraitDepth, type PortraitDepthOver } from '../../../tokenLooks/portraitDepth';
import { drawPortrait, type PortraitEffect, type PortraitFit, type PortraitLook } from '../../../tokenLooks/portraitLayout';
import { RevealImage } from '../primitives/RevealImage';
import { Skeleton } from '../primitives/Skeleton';
import { MovingPicture } from './MovingPicture';
import { useMovingLook } from './movingLook';
import { companionArtInset, companionImageUrl, portraitLayerWidth, type CompanionLook } from '../../../tokenLooks/companionLook';
import './token-portrait.scss';
import './token-portrait-look.scss';
import './token-portrait-depth.scss';

export interface TokenPortraitProps {
  /** The art; ignored while `pending`. Null shows the token without art: its ring, background and effects alone. */
  src: string | null;
  /** What the token wears, as the map draws it: its ring in its colour or none, background, whole art, effects. */
  look: PortraitLook;
  alt: string;
  /** How much of the token fits inside the box. Defaults to the whole silhouette. */
  fit?: PortraitFit | undefined;
  /** Draws the whole art faintly behind, unclipped: what a drag brings into view on a card. */
  ghost?: boolean | undefined;
  /** Draws quiet CSS depth where the look has depth on (cards and overflow stages); lists and grids stay flat. */
  depth?: boolean | undefined;
  ref?: React.Ref<HTMLDivElement> | undefined;
  className?: string | undefined;
  style?: React.CSSProperties | undefined;
  /** Defer loading until the portrait nears the viewport, for long lists. */
  lazy?: boolean | undefined;
  /** Rings and effects that move do, where one is chosen; in lists they show their stills. */
  moving?: boolean | undefined;
  /** Holds the art's place with a placeholder until it can be painted, then fades it in. */
  reveal?: boolean | undefined;
  /** The art is not there yet: the frame shows its placeholder alone. */
  pending?: boolean | undefined;
  /** Shown in the frame in place of revealed art that could not be loaded. */
  fallback?: React.ReactNode;
  /** What other plugins draw on the token (`AtlasApi.tokens.addLook`); without it the portrait is Atlas' own. */
  companion?: CompanionLook | undefined;
}

function Art({ src, alt, lazy, reveal, pending, fallback }: Pick<TokenPortraitProps, 'alt' | 'lazy' | 'reveal' | 'pending' | 'fallback'> & { src: string }): React.JSX.Element {
  if (pending) return <Skeleton className="atlas-image-placeholder" live />;
  if (reveal) return <RevealImage src={src} alt={alt} lazy={lazy} fallback={fallback} />;
  return <img src={src} alt={alt} draggable={false} decoding="async" loading={lazy ? 'lazy' : undefined} />;
}

/** A part of a look that lies as a still and moves over it once its video, if it has one, shows its first frame. */
function MovingLayer({ className, style, video, colour, children }: { className: string; style: React.CSSProperties | undefined; video: string | null; colour: string | null; children?: React.ReactNode }): React.JSX.Element {
  const [shown, setShown] = React.useState<string | null>(null);
  return (
    <div className={video !== null && shown === video ? `${className} atlas-token-portrait__still-gone` : className} style={style}>
      {video !== null && <MovingPicture key={video} video={video} colour={colour} onShown={() => setShown(video)} />}
      {children}
    </div>
  );
}

const effectLayer = (effect: PortraitEffect, videos: readonly (string | null)[]): React.JSX.Element => (
  <MovingLayer key={effect.index} className={`atlas-token-portrait__effect atlas-token-portrait__effect--${effect.behind ? 'behind' : 'front'}`} style={effect.style} video={videos[effect.index] ?? null} colour={effect.tint} />
);

/** A companion's layers under a portrait's art or over its ring. */
function CompanionLayers({ look, framed, ringColor, place }: { look: CompanionLook; framed: boolean; ringColor: string | null; place: 'over' | 'under' }): React.JSX.Element | null {
  const layers = look[place];
  if (layers.length === 0) return null;
  return (
    <div className={`atlas-token-look atlas-token-look--${place}`} aria-hidden="true">
      {layers.map((layer, index) => {
        const width = `${portraitLayerWidth(layer, look, framed)}%`;
        if (!layer.tint) return <img key={index} className="atlas-token-look__layer" src={layer.image} alt="" draggable={false} style={{ width }} />;
        const mask = companionImageUrl(layer.image);
        const style = { width, maskImage: mask, WebkitMaskImage: mask, ...(ringColor ? { '--atlas-token-ring-color': ringColor } : {}) } as React.CSSProperties;
        return (
          <span key={index} className="atlas-token-look__layer atlas-token-look__layer--tinted" style={style}>
            <img src={layer.image} alt="" draggable={false} />
          </span>
        );
      })}
    </div>
  );
}

function overStyles(over: PortraitDepthOver): { stage: React.CSSProperties; art: React.CSSProperties } {
  const stage: Record<string, string> = { inset: over.stageInset };
  if (over.radialMask !== null) stage['--atlas-depth-radial'] = over.radialMask;
  const art: Record<string, string> = { inset: over.artInset, '--atlas-depth-over-image': over.image, '--atlas-depth-over-size': over.size };
  if (over.artMask !== null) art['--atlas-depth-art-mask'] = over.artMask;
  return { stage, art };
}

/** The art over the ring; as a `shadow`, what falls of it beside the ring. */
function DepthOverLayer({ over, shadow = false }: { over: PortraitDepthOver; shadow?: boolean }): React.JSX.Element {
  const { stage, art } = overStyles(over);
  const layer = (
    <div className="atlas-token-depth__stage" style={stage}>
      <div className="atlas-token-depth__art" style={art} />
    </div>
  );
  return shadow ? <div className="atlas-token-depth__shadow" style={{ '--atlas-depth-fall': '5.2cqi, 7cqi' } as React.CSSProperties}>{layer}</div> : layer;
}

/** What falls of the art over the ring on the ring itself, which cuts it. */
function DepthRingShadow({ over }: { over: PortraitDepthOver }): React.JSX.Element {
  return (
    <div className="atlas-token-depth__shadow" style={{ '--atlas-depth-fall': '2.6cqi, 3.4cqi' } as React.CSSProperties}>
      <div className="atlas-token-depth__art" style={{ ...overStyles(over).art, inset: over.inRingInset }} />
    </div>
  );
}

/** Token art as the map draws it (`drawPortrait`): in its ring, on its background, its wings within the box. No canvas. */
export function TokenPortrait({ src, look, alt, fit, ghost = false, depth = false, ref, className, style, lazy, reveal, pending, fallback, moving = false, companion }: TokenPortraitProps): React.JSX.Element {
  const moved = useMovingLook(look, moving);
  const drawing = React.useMemo(() => drawPortrait(moved.look, src, fit, ghost), [moved.look, src, fit, ghost]);
  const depthDrawing = React.useMemo(() => (depth ? drawPortraitDepth(moved.look, src, fit) : null), [depth, moved.look, src, fit]);
  const classes = ['atlas-token-portrait', drawing.framed ? '' : 'atlas-token-portrait--unframed', ...drawing.classes, ...(depthDrawing?.classes ?? []), className ?? ''];
  // A plugin's own ring stands in for Atlas', which stays in the tree unseen: a statblock drawn for a device
  // (`drawnTree`) carries no plugin's pictures and no style it does not know, so there Atlas' ring shows again.
  const ringStyle = drawing.ringColour === null && !companion?.hideRing
    ? undefined
    : ({ ...(drawing.ringColour !== null && { '--atlas-token-ring-color': drawing.ringColour }), ...(companion?.hideRing && { display: 'none' }) } as React.CSSProperties);
  const ring = drawing.framed && (
    <MovingLayer className="atlas-token-ring" style={ringStyle} video={moved.ringVideo} colour={drawing.ringColour}>
      {depthDrawing?.over && <DepthRingShadow over={depthDrawing.over} />}
    </MovingLayer>
  );
  const artInset = companionArtInset(companion, drawing.framed);
  const layers = (place: 'over' | 'under'): React.JSX.Element | null => (companion ? <CompanionLayers look={companion} framed={drawing.framed} ringColor={drawing.ringColour} place={place} /> : null);

  return (
    <div ref={ref} className={classes.filter(Boolean).join(' ')} style={{ ...drawing.style, ...depthDrawing?.style, ...style }}>
      {drawing.ghost && <div className="atlas-token-portrait__ghost" style={drawing.ghost} />}
      {drawing.effects.filter((effect) => effect.behind).map((effect) => effectLayer(effect, moved.effectVideos))}
      {layers('under')}
      {depthDrawing?.over && <DepthOverLayer over={depthDrawing.over} shadow />}
      {depthDrawing?.hasBack && (
        <div className="atlas-token-depth__back">
          <div className="atlas-token-depth__back-paint" />
        </div>
      )}
      {(src !== null || pending || drawing.wholeArt) && (
        <div className="atlas-token-image-wrapper" style={artInset === undefined ? undefined : { inset: artInset }}>
          {(src !== null || pending) && <Art src={src ?? ''} alt={alt} lazy={lazy} reveal={reveal} pending={pending} fallback={fallback} />}
        </div>
      )}
      {depthDrawing && ring ? <div className="atlas-token-depth__ring">{ring}</div> : ring}
      {depthDrawing?.over && <DepthOverLayer over={depthDrawing.over} shadow={false} />}
      {drawing.effects.filter((effect) => !effect.behind).map((effect) => effectLayer(effect, moved.effectVideos))}
      {layers('over')}
    </div>
  );
}
