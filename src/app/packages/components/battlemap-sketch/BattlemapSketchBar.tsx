import React, { useId, useSyncExternalStore } from 'react';
import { BrickWall, Check, CircleDot, Cylinder, DoorClosed, DoorOpen, Droplets, Eraser, Flame, Gem, Landmark, Mountain, Paintbrush, Pencil, PencilLine, Slash, Sprout, Square, Trees, Triangle, Undo2, Waves, X } from 'lucide-react';
import { finishSketch } from '../../../battlemapSketch/finishSketch';
import { SKETCH_BRUSH_INKS, SKETCH_DISPLAYS, SKETCH_KINDS, SKETCH_SIZES, sketchInk, sketchSheet, type SketchDisplay, type SketchBrush, type SketchKind, type SketchPen, type SketchSize, type SketchTool } from '../../../battlemapSketch/sketchInks';
import { cancelSketch, setSketchBrush, setSketchDisplay, setSketchKind, setSketchLook, setSketchPen, setSketchSize, setSketchTool, undoSketchStroke } from '../../../battlemapSketch/sketchSession';
import { backToSketch, keepSketchMap } from '../../../battlemapSketch/sketchPreview';
import { sketchStateOf } from '../../../battlemapSketch/sketchState';
import { DUNGEON_STYLES, type DungeonStyleId } from '../../../dungeons/styleCatalog';
import { t } from '../../../i18n';
import { useAtlasUI } from '../../../react/root/AtlasUIContext';
import { useAtlasStore } from '../../../react/ViewStoreContext';
import { runInBackground } from '../../../utils/backgroundTask';
import { Button } from '../primitives/button';
import { SegmentedControl, type SegmentedOption } from '../primitives/SegmentedControl';
import { Select, type SelectOption } from '../primitives/Select';
import { ToolButton } from '../primitives/ToolButton';
import { TooltipProvider } from '../primitives/tooltip';
import './battlemap-sketch.scss';

const KINDS: SelectOption<SketchKind>[] = SKETCH_KINDS.map((kind) => ({ value: kind, label: t(`dungeon.theme.${kind}`) }));

const LOOKS: SelectOption<DungeonStyleId>[] = DUNGEON_STYLES.map(({ id }) => ({ value: id, label: t(`dungeon.style.${id}`) }));

const DISPLAYS: readonly SegmentedOption<SketchDisplay>[] = SKETCH_DISPLAYS.map((display) => ({ value: display, label: t('tableStream.sketch.display.inches', { inches: display }) }));

const SIZE_NAMES: Readonly<Record<SketchSize, string>> = {
  small: t('tableStream.sketch.size.small'),
  medium: t('tableStream.sketch.size.medium'),
  large: t('tableStream.sketch.size.large'),
};

/** The sheet sizes as a display has them: the large one's squares are an inch on it, so it has fewer on a smaller display. */
const sizesOn = (display: SketchDisplay): SegmentedOption<SketchSize>[] => SKETCH_SIZES.map((size) => ({ value: size, label: t('tableStream.sketch.size.squares', { ...sketchSheet(size, display) }), ariaLabel: SIZE_NAMES[size] }));

const TOOLS: readonly { tool: SketchTool; icon: typeof BrickWall; label: string }[] = [
  { tool: 'free', icon: Pencil, label: t('tableStream.sketch.tool.free') },
  { tool: 'line', icon: Slash, label: t('tableStream.sketch.tool.line') },
  { tool: 'square', icon: Square, label: t('tableStream.sketch.tool.square') },
  { tool: 'eraser', icon: Eraser, label: t('tableStream.sketch.tool.eraser') },
];

const PENS: readonly { pen: SketchPen; icon: typeof BrickWall; label: string }[] = [
  { pen: 'wall', icon: BrickWall, label: t('tableStream.sketch.pen.wall') },
  { pen: 'rock', icon: Mountain, label: t('tableStream.sketch.pen.rock') },
  { pen: 'brush', icon: Paintbrush, label: t('tableStream.sketch.pen.brush') },
  { pen: 'opening', icon: DoorOpen, label: t('tableStream.sketch.pen.opening') },
  { pen: 'door', icon: DoorClosed, label: t('tableStream.sketch.pen.door') },
];

const BRUSHES: readonly { brush: SketchBrush; icon: typeof BrickWall; label: string }[] = [
  { brush: 'foliage', icon: Trees, label: t('tableStream.sketch.brush.foliage') },
  { brush: 'water', icon: Waves, label: t('tableStream.sketch.brush.water') },
  { brush: 'pillar', icon: Cylinder, label: t('tableStream.sketch.brush.pillar') },
  { brush: 'statue', icon: Landmark, label: t('tableStream.sketch.brush.statue') },
  { brush: 'fountain', icon: Droplets, label: t('tableStream.sketch.brush.fountain') },
  { brush: 'well', icon: CircleDot, label: t('tableStream.sketch.brush.well') },
  { brush: 'campfire', icon: Flame, label: t('tableStream.sketch.brush.campfire') },
  { brush: 'stalagmites', icon: Triangle, label: t('tableStream.sketch.brush.stalagmites') },
  { brush: 'crystals', icon: Gem, label: t('tableStream.sketch.brush.crystals') },
  { brush: 'mushrooms', icon: Sprout, label: t('tableStream.sketch.brush.mushrooms') },
];

/**
 * The battlemap sketch's bar (GM only, below the scene tabs while a sketch runs and its sheet is
 * the scene shown): the map's theme and style, the display it is made for, how many squares the sheet has, how a press draws (or that it erases), the pen in hand (each with its ink under it), taking the
 * last line back, and ending the sketch with or without a map. Once the map is made, the bar
 * stands on the map and on the sheet alike and asks one thing: keep the map, or go back to the sketch.
 */
export function BattlemapSketchBar(): React.ReactElement | null {
  const { app } = useAtlasUI();
  const kindLabel = useId();
  const lookLabel = useId();
  const mapPath = useAtlasStore((state) => state.mapPath);
  const sketches = sketchStateOf(app);
  const sketch = useSyncExternalStore(sketches.subscribe, sketches.get);
  if (!sketch || (sketch.scenePath !== mapPath && sketch.preview?.scenePath !== mapPath)) return null;
  if (sketch.preview) {
    return (
      <div className="atlas-battlemap-sketch" role="group" aria-label={t('tableStream.sketch.bar')}>
        <div className="atlas-vtt-toolbar atlas-battlemap-sketch__preview">
          <span className="atlas-battlemap-sketch__hint">{t('tableStream.sketch.preview')}</span>
          <Button variant="outline" size="sm" disabled={sketch.busy} onClick={() => runInBackground(backToSketch(app), 'Taking the map of the battlemap sketch back')}>
            <PencilLine aria-hidden="true" />
            {t('tableStream.sketch.back')}
          </Button>
          <Button size="sm" disabled={sketch.busy} onClick={() => runInBackground(keepSketchMap(app), 'Keeping the map of the battlemap sketch')}>
            <Check aria-hidden="true" />
            {t('tableStream.sketch.keep')}
          </Button>
        </div>
      </div>
    );
  }
  return (
    <TooltipProvider delayDuration={300}>
      <div className="atlas-battlemap-sketch" role="group" aria-label={t('tableStream.sketch.bar')}>
        <div className="atlas-vtt-toolbar">
          <span id={kindLabel} className="atlas-battlemap-sketch__hint">{t('tableStream.sketch.kind')}</span>
          <Select value={sketch.kind} options={KINDS} onChange={(kind) => setSketchKind(app, kind)} labelledBy={kindLabel} disabled={sketch.busy} />
          <span id={lookLabel} className="atlas-battlemap-sketch__hint">{t('tableStream.sketch.look')}</span>
          <Select value={sketch.look} options={LOOKS} onChange={(look) => setSketchLook(app, look)} labelledBy={lookLabel} disabled={sketch.busy} />
          <SegmentedControl value={sketch.display} options={DISPLAYS} onChange={(display) => setSketchDisplay(app, display)} ariaLabel={t('tableStream.sketch.display')} disabled={sketch.busy} pill />
          <SegmentedControl value={sketch.size} options={sizesOn(sketch.display)} onChange={(size) => setSketchSize(app, size)} ariaLabel={t('tableStream.sketch.size')} disabled={sketch.busy} pill />
          {TOOLS.map(({ tool, icon, label }) => (
            <ToolButton key={tool} icon={icon} label={label} isActive={sketch.tool === tool} disabled={sketch.busy} onClick={() => setSketchTool(app, tool)} tooltipSide="bottom" />
          ))}
          <span className="atlas-battlemap-sketch__rule" aria-hidden="true" />
          {PENS.map(({ pen, icon, label }) => (
            <span key={pen} className="atlas-battlemap-sketch__pen" style={{ '--atlas-battlemap-sketch-ink': sketchInk(pen, sketch.brush) } as React.CSSProperties}>
              <ToolButton icon={icon} label={label} isActive={sketch.pen === pen && sketch.tool !== 'eraser'} disabled={sketch.busy} onClick={() => setSketchPen(app, pen)} tooltipSide="bottom" />
            </span>
          ))}
          <ToolButton icon={Undo2} label={t('tableStream.sketch.undo')} isActive={false} disabled={sketch.busy} onClick={() => undoSketchStroke(app)} tooltipSide="bottom" />
          <ToolButton icon={X} label={t('tableStream.sketch.cancel')} isActive={false} disabled={sketch.busy} onClick={() => runInBackground(cancelSketch(app), 'Cancelling the battlemap sketch')} tooltipSide="bottom" />
          <ToolButton
            icon={Check}
            label={sketch.busy ? t('tableStream.sketch.making') : t('tableStream.sketch.done')}
            isActive={sketch.busy}
            disabled={sketch.busy}
            onClick={() => runInBackground(finishSketch(app), 'Making a map of the battlemap sketch')}
            tooltipSide="bottom"
          />
        </div>
        {sketch.pen === 'brush' && (
          <div className="atlas-vtt-toolbar atlas-battlemap-sketch__brushes" role="group" aria-label={t('tableStream.sketch.brush')}>
            {BRUSHES.map(({ brush, icon, label }) => (
              <span key={brush} className="atlas-battlemap-sketch__pen" style={{ '--atlas-battlemap-sketch-ink': SKETCH_BRUSH_INKS[brush] } as React.CSSProperties}>
                <ToolButton icon={icon} label={label} isActive={sketch.brush === brush && sketch.tool !== 'eraser'} disabled={sketch.busy} onClick={() => setSketchBrush(app, brush)} tooltipSide="bottom" />
              </span>
            ))}
          </div>
        )}
      </div>
    </TooltipProvider>
  );
}
