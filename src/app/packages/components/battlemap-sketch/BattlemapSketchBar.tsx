import React, { useSyncExternalStore } from 'react';
import { BrickWall, Check, DoorClosed, DoorOpen, Eraser, Mountain, Pencil, PencilLine, Slash, Square, Undo2, X } from 'lucide-react';
import { finishSketch } from '../../../battlemapSketch/finishSketch';
import { SKETCH_INKS, SKETCH_SHEETS, SKETCH_SIZES, type SketchKind, type SketchPen, type SketchSize, type SketchTool } from '../../../battlemapSketch/sketchInks';
import { cancelSketch, setSketchKind, setSketchPen, setSketchSize, setSketchTool, undoSketchStroke } from '../../../battlemapSketch/sketchSession';
import { backToSketch, keepSketchMap } from '../../../battlemapSketch/sketchPreview';
import { sketchStateOf } from '../../../battlemapSketch/sketchState';
import { t } from '../../../i18n';
import { useAtlasUI } from '../../../react/root/AtlasUIContext';
import { useAtlasStore } from '../../../react/ViewStoreContext';
import { runInBackground } from '../../../utils/backgroundTask';
import { Button } from '../primitives/button';
import { SegmentedControl, type SegmentedOption } from '../primitives/SegmentedControl';
import { ToolButton } from '../primitives/ToolButton';
import { TooltipProvider } from '../primitives/tooltip';
import './battlemap-sketch.scss';

const KINDS: readonly SegmentedOption<SketchKind>[] = [
  { value: 'cave', label: t('tableStream.sketch.kind.cave') },
  { value: 'building', label: t('tableStream.sketch.kind.building') },
];

const SIZE_NAMES: Readonly<Record<SketchSize, string>> = {
  small: t('tableStream.sketch.size.small'),
  medium: t('tableStream.sketch.size.medium'),
  large: t('tableStream.sketch.size.large'),
};

const SIZES: readonly SegmentedOption<SketchSize>[] = SKETCH_SIZES.map((size) => ({ value: size, label: t('tableStream.sketch.size.squares', SKETCH_SHEETS[size]), ariaLabel: SIZE_NAMES[size] }));

const TOOLS: readonly { tool: SketchTool; icon: typeof BrickWall; label: string }[] = [
  { tool: 'free', icon: Pencil, label: t('tableStream.sketch.tool.free') },
  { tool: 'line', icon: Slash, label: t('tableStream.sketch.tool.line') },
  { tool: 'square', icon: Square, label: t('tableStream.sketch.tool.square') },
  { tool: 'eraser', icon: Eraser, label: t('tableStream.sketch.tool.eraser') },
];

const PENS: readonly { pen: SketchPen; icon: typeof BrickWall; label: string }[] = [
  { pen: 'wall', icon: BrickWall, label: t('tableStream.sketch.pen.wall') },
  { pen: 'rock', icon: Mountain, label: t('tableStream.sketch.pen.rock') },
  { pen: 'opening', icon: DoorOpen, label: t('tableStream.sketch.pen.opening') },
  { pen: 'door', icon: DoorClosed, label: t('tableStream.sketch.pen.door') },
];

/**
 * The battlemap sketch's bar (GM only, below the scene tabs while a sketch runs and its sheet is
 * the scene shown): what the map becomes, how many squares the sheet has, how a press draws (or that it erases), the pen in hand (each with its ink under it), taking the
 * last line back, and ending the sketch with or without a map. Once the map is made, the bar
 * stands on the map and on the sheet alike and asks one thing: keep the map, or go back to the sketch.
 */
export function BattlemapSketchBar(): React.ReactElement | null {
  const { app } = useAtlasUI();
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
          <SegmentedControl value={sketch.kind} options={KINDS} onChange={(kind) => setSketchKind(app, kind)} ariaLabel={t('tableStream.sketch.kind')} disabled={sketch.busy} pill />
          <SegmentedControl value={sketch.size} options={SIZES} onChange={(size) => setSketchSize(app, size)} ariaLabel={t('tableStream.sketch.size')} disabled={sketch.busy} pill />
          {TOOLS.map(({ tool, icon, label }) => (
            <ToolButton key={tool} icon={icon} label={label} isActive={sketch.tool === tool} disabled={sketch.busy} onClick={() => setSketchTool(app, tool)} tooltipSide="bottom" />
          ))}
          <span className="atlas-battlemap-sketch__rule" aria-hidden="true" />
          {PENS.map(({ pen, icon, label }) => (
            <span key={pen} className="atlas-battlemap-sketch__pen" style={{ '--atlas-battlemap-sketch-ink': SKETCH_INKS[pen] } as React.CSSProperties}>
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
      </div>
    </TooltipProvider>
  );
}
