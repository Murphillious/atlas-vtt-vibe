import { drawPortrait, PORTRAIT_PROPERTIES, type PortraitDrawing, type PortraitEffect, type PortraitFit, type PortraitLook } from '../../../tokenLooks/portraitLayout';
import { companionArtInset, companionImageUrl, portraitLayerWidth, type CompanionLook } from '../../../tokenLooks/companionLook';
import './token-portrait.scss';
import './token-portrait-look.scss';

interface TokenPortraitElementOptions {
  src: string;
  alt: string;
  /** What the token wears, as the map draws it. */
  look: PortraitLook;
  fit?: PortraitFit | undefined;
  cls?: string | undefined;
  /** What other plugins draw on the token (`companionLookOf`); without it the portrait is Atlas' own. */
  companion?: CompanionLook | undefined;
}

/** `TokenPortrait` for panels built with the DOM instead of React: the same elements and classes. */
export function createTokenPortrait(parent: HTMLElement, { src, alt, look, fit, cls, companion }: TokenPortraitElementOptions): HTMLElement {
  const portrait = parent.createDiv({ cls: 'atlas-token-portrait' });
  const art = portrait.createDiv({ cls: 'atlas-token-image-wrapper' });
  art.createEl('img', { attr: { src, alt, draggable: 'false', decoding: 'async' } });
  dressTokenPortrait(portrait, look, src, fit);
  if (cls) portrait.addClass(cls);
  if (companion) wearCompanionLook(portrait, art, companion, drawPortrait(look, src, fit));
  return portrait;
}

/** `TokenPortrait`'s companion layers for a portrait built with the DOM; `before` is the element the layers go in front of, the end without one. */
function addCompanionLayers(portrait: HTMLElement, look: CompanionLook, framed: boolean, ringColor: string | null, place: 'over' | 'under', before: Element | null = null): void {
  const layers = look[place];
  if (layers.length === 0) return;
  const holder = portrait.createDiv({ cls: `atlas-token-look atlas-token-look--${place}`, attr: { 'aria-hidden': 'true' } });
  if (before) portrait.insertBefore(holder, before);
  for (const layer of layers) {
    const width = `${portraitLayerWidth(layer, look, framed)}%`;
    if (!layer.tint) {
      holder.createEl('img', { cls: 'atlas-token-look__layer', attr: { src: layer.image, alt: '', draggable: 'false' } }).style.width = width;
      continue;
    }
    const tinted = holder.createSpan({ cls: 'atlas-token-look__layer atlas-token-look__layer--tinted' });
    tinted.style.width = width;
    tinted.style.setProperty('mask-image', companionImageUrl(layer.image));
    tinted.style.setProperty('-webkit-mask-image', companionImageUrl(layer.image));
    if (ringColor) tinted.style.setProperty('--atlas-token-ring-color', ringColor);
    tinted.createEl('img', { attr: { src: layer.image, alt: '', draggable: 'false' } });
  }
}

/** A companion's layers under the art and over everything, the room it leaves the art, and its own ring in place of Atlas'. Nothing built here is drawn again for a device, so Atlas' ring is left out. */
function wearCompanionLook(portrait: HTMLElement, art: HTMLElement, companion: CompanionLook, drawing: PortraitDrawing): void {
  const inset = companionArtInset(companion, drawing.framed);
  if (inset !== undefined) art.style.inset = inset;
  if (companion.hideRing) portrait.querySelector(':scope > .atlas-token-ring')?.remove();
  addCompanionLayers(portrait, companion, drawing.framed, drawing.ringColour, 'under', art);
  addCompanionLayers(portrait, companion, drawing.framed, drawing.ringColour, 'over');
}

/** Puts `look` on a portrait `createTokenPortrait` built, in place of the one it wore: its ring, colour and parts. */
export function dressTokenPortrait(portrait: HTMLElement, look: PortraitLook, src: string, fit?: PortraitFit): void {
  const drawing = drawPortrait(look, src, fit);
  for (const name of [...portrait.classList]) if (name.startsWith('atlas-token-portrait--')) portrait.removeClass(name);
  portrait.toggleClass('atlas-token-portrait--unframed', !drawing.framed);
  for (const name of drawing.classes) portrait.addClass(name);
  for (const name of PORTRAIT_PROPERTIES) portrait.style.removeProperty(name);
  for (const [name, value] of Object.entries(drawing.style)) portrait.style.setProperty(name, value);
  let ring = portrait.querySelector<HTMLElement>(':scope > .atlas-token-ring');
  if (!drawing.framed) ring?.remove();
  else {
    ring ??= portrait.createDiv({ cls: 'atlas-token-ring' });
    if (drawing.ringColour === null) ring.style.removeProperty('--atlas-token-ring-color');
    else ring.style.setProperty('--atlas-token-ring-color', drawing.ringColour);
  }
  dressEffects(portrait, drawing.effects);
}

/** The look's effects as the React portrait draws them: behind ones before the art, front ones last. */
function dressEffects(portrait: HTMLElement, effects: readonly PortraitEffect[]): void {
  for (const layer of portrait.querySelectorAll(':scope > .atlas-token-portrait__effect')) layer.remove();
  const art = portrait.querySelector(':scope > .atlas-token-image-wrapper');
  for (const effect of effects) {
    const layer = portrait.ownerDocument.createElement('div');
    layer.className = `atlas-token-portrait__effect atlas-token-portrait__effect--${effect.behind ? 'behind' : 'front'}`;
    for (const [name, value] of Object.entries(effect.style)) layer.style.setProperty(name, value);
    if (effect.behind) portrait.insertBefore(layer, art);
    else portrait.appendChild(layer);
  }
}
