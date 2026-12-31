import React, { useId, useSyncExternalStore } from 'react';
import { ArrowUpDown, Bridge, Fence, Footprints, SquareEqual, WavesVertical, BrickWall, ChartNoAxesColumnIncreasing, Check, ChevronsDown, ChevronsUp, Circle, CircleArrowDown, CircleDashed, CircleDot, Cylinder, DoorClosed, DoorOpen, Droplets, Eraser, Flame, Gem, Grid2x2, Landmark, Layers, Logs, Minus, Mountain, Move, Paintbrush, Pencil, PencilLine, Plus, RefreshCw, RotateCw, Route, Scissors, Signal, Spline, Slash, Sprout, Square, SquareArrowDown, TreePalm, Trees, Triangle, Undo2, Waves, X } from 'lucide-react';
import { finishSketch, redrawSketchMap } from '../../../battlemapSketch/finishSketch';
import { drawsNothing, isStepsBrush, SKETCH_BRUSH_INKS, SKETCH_DISPLAYS, SKETCH_GRID, SKETCH_KINDS, sketchInk, sketchSheet, type SketchDisplay, type SketchBrush, type SketchKind, type SketchPen, type SketchTool } from '../../../battlemapSketch/sketchInks';
import { cancelSketch, setSketchBrush, setSketchDescend, setSketchDisplay, setSketchEraseWhole, setSketchKind, setSketchLook, setSketchPen, setSketchTool, setSketchTurn, stepSketchGrid, undoSketchStroke } from '../../../battlemapSketch/sketchSession';
import { backToSketch, keepSketchMap } from '../../../battlemapSketch/sketchPreview';
import { sketchStateOf } from '../../../battlemapSketch/sketchState';
import { t } from '../../../i18n';
import { useAtlasUI } from '../../../react/root/AtlasUIContext';
import { useAtlasStore } from '../../../react/ViewStoreContext';
import { runInBackground } from '../../../utils/backgroundTask';
import { Button } from '../primitives/button';
import { Select, type SelectOption } from '../primitives/Select';
import { ToolButton } from '../primitives/ToolButton';
import { TooltipProvider } from '../primitives/tooltip';
import { SketchStylePicker } from './SketchStylePicker';
import './battlemap-sketch.scss';

const KINDS: SelectOption<SketchKind>[] = SKETCH_KINDS.map((kind) => ({ value: kind, label: t(`dungeon.theme.${kind}`) }));

const DISPLAYS: SelectOption<SketchDisplay>[] = SKETCH_DISPLAYS.map((display) => ({ value: display, label: t('tableStream.sketch.display.inches', { inches: display }) }));

const TOOLS: readonly { tool: SketchTool; icon: typeof BrickWall; label: string }[] = [
  { tool: 'free', icon: Pencil, label: t('tableStream.sketch.tool.free') },
  { tool: 'line', icon: Slash, label: t('tableStream.sketch.tool.line') },
  { tool: 'square', icon: Square, label: t('tableStream.sketch.tool.square') },
  { tool: 'circle', icon: Circle, label: t('tableStream.sketch.tool.circle') },
  { tool: 'cells', icon: Grid2x2, label: t('tableStream.sketch.tool.cells') },
  { tool: 'move', icon: Move, label: t('tableStream.sketch.tool.move') },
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
  { brush: 'river', icon: WavesVertical, label: t('tableStream.sketch.brush.river') },
  { brush: 'stream', icon: Spline, label: t('tableStream.sketch.brush.stream') },
  { brush: 'road', icon: Route, label: t('tableStream.sketch.brush.road') },
  { brush: 'path', icon: Footprints, label: t('tableStream.sketch.brush.path') },
  { brush: 'footBridge', icon: Fence, label: t('tableStream.sketch.brush.footBridge') },
  { brush: 'woodBridge', icon: Bridge, label: t('tableStream.sketch.brush.woodBridge') },
  { brush: 'stoneBridge', icon: SquareEqual, label: t('tableStream.sketch.brush.stoneBridge') },
  { brush: 'pillar', icon: Cylinder, label: t('tableStream.sketch.brush.pillar') },
  { brush: 'statue', icon: Landmark, label: t('tableStream.sketch.brush.statue') },
  { brush: 'fountain', icon: Droplets, label: t('tableStream.sketch.brush.fountain') },
  { brush: 'well', icon: CircleDot, label: t('tableStream.sketch.brush.well') },
  { brush: 'campfire', icon: Flame, label: t('tableStream.sketch.brush.campfire') },
  { brush: 'stalagmites', icon: Triangle, label: t('tableStream.sketch.brush.stalagmites') },
  { brush: 'crystals', icon: Gem, label: t('tableStream.sketch.brush.crystals') },
  { brush: 'mushrooms', icon: Sprout, label: t('tableStream.sketch.brush.mushrooms') },
  { brush: 'dais', icon: ChevronsUp, label: t('tableStream.sketch.brush.dais') },
  { brush: 'platform', icon: Layers, label: t('tableStream.sketch.brush.platform') },
  { brush: 'island', icon: TreePalm, label: t('tableStream.sketch.brush.island') },
  { brush: 'pit', icon: ChevronsDown, label: t('tableStream.sketch.brush.pit') },
  { brush: 'stonePit', icon: SquareArrowDown, label: t('tableStream.sketch.brush.stonePit') },
  { brush: 'darkPit', icon: CircleArrowDown, label: t('tableStream.sketch.brush.darkPit') },
  { brush: 'hole', icon: CircleDashed, label: t('tableStream.sketch.brush.hole') },
  { brush: 'stoneSteps', icon: ChartNoAxesColumnIncreasing, label: t('tableStream.sketch.brush.stoneSteps') },
  { brush: 'woodSteps', icon: Logs, label: t('tableStream.sketch.brush.woodSteps') },
  { brush: 'earthSteps', icon: Signal, label: t('tableStream.sketch.brush.earthSteps') },
];

/**
 * The battlemap sketch's bar (GM only, below the scene tabs while a sketch runs and its sheet is
 * the scene shown): the map's theme and style, the display it is made for and how large a square is on it, how a press draws (or that it erases), the pen in hand (each with its ink under it), taking the
 * last line back, and ending the sketch with or without a map. Once the map is made, the bar
 * stands on the map with the same pens, which now draw on the map: it is drawn anew with them,
 * kept, or taken back to the sketch. Its squares are set by then; its theme and style are not.
 */
export function BattlemapSketchBar(): React.ReactElement | null {
  const { app } = useAtlasUI();
  const kindLabel = useId();
  const lookLabel = useId();
  const displayLabel = useId();
  const mapPath = useAtlasStore((state) => state.mapPath);
  const sketches = sketchStateOf(app);
  const sketch = useSyncExternalStore(sketches.subscribe, sketches.get);
  if (!sketch || (sketch.scenePath !== mapPath && sketch.preview?.scenePath !== mapPath)) return null;
  const onMap = sketch.preview !== null;
  const sheet = sketchSheet(sketch.display, sketch.grid);
  return (
    <TooltipProvider delayDuration={300}>
      <div className="atlas-battlemap-sketch" role="group" aria-label={t('tableStream.sketch.bar')}>
        <div className="atlas-vtt-toolbar">
          <span id={kindLabel} className="atlas-battlemap-sketch__hint">{t('tableStream.sketch.kind')}</span>
          <Select value={sketch.kind} options={KINDS} onChange={(kind) => setSketchKind(app, kind)} labelledBy={kindLabel} disabled={sketch.busy} />
          <span id={lookLabel} className="atlas-battlemap-sketch__hint">{t('tableStream.sketch.look')}</span>
          <SketchStylePicker app={app} value={sketch.look} onChange={(look) => setSketchLook(app, look)} labelledBy={lookLabel} disabled={sketch.busy} />
          <span id={displayLabel} className="atlas-battlemap-sketch__hint">{t('tableStream.sketch.display')}</span>
          <Select value={sketch.display} options={DISPLAYS} onChange={(display) => setSketchDisplay(app, display)} labelledBy={displayLabel} disabled={sketch.busy || onMap} />
          <ToolButton icon={Minus} label={t('tableStream.sketch.grid.down')} isActive={false} disabled={sketch.busy || onMap || sketch.grid <= SKETCH_GRID.least} onClick={() => stepSketchGrid(app, -1)} tooltipSide="bottom" />
          <span className="atlas-battlemap-sketch__hint" aria-live="polite">{t('tableStream.sketch.grid.now', { inches: sketch.grid, columns: sheet.columns, rows: Math.round(sheet.rows) })}</span>
          <ToolButton icon={Plus} label={t('tableStream.sketch.grid.up')} isActive={false} disabled={sketch.busy || onMap || sketch.grid >= SKETCH_GRID.most} onClick={() => stepSketchGrid(app, 1)} tooltipSide="bottom" />
          <span className="atlas-battlemap-sketch__rule" aria-hidden="true" />
          {TOOLS.map(({ tool, icon, label }) => (
            <ToolButton key={tool} icon={icon} label={label} isActive={sketch.tool === tool} disabled={sketch.busy} onClick={() => setSketchTool(app, tool)} tooltipSide="bottom" />
          ))}
          {sketch.tool === 'eraser' && <ToolButton icon={Scissors} label={t('tableStream.sketch.erasePart')} isActive={!sketch.eraseWhole} disabled={sketch.busy} onClick={() => setSketchEraseWhole(app, !sketch.eraseWhole)} tooltipSide="bottom" />}
          <span className="atlas-battlemap-sketch__rule" aria-hidden="true" />
          {PENS.map(({ pen, icon, label }) => (
            <span key={pen} className="atlas-battlemap-sketch__pen" style={{ '--atlas-battlemap-sketch-ink': sketchInk(pen, sketch.brush) } as React.CSSProperties}>
              <ToolButton icon={icon} label={label} isActive={sketch.pen === pen && !drawsNothing(sketch.tool)} disabled={sketch.busy} onClick={() => setSketchPen(app, pen)} tooltipSide="bottom" />
            </span>
          ))}
          <ToolButton icon={Undo2} label={t('tableStream.sketch.undo')} isActive={false} disabled={sketch.busy} onClick={() => undoSketchStroke(app)} tooltipSide="bottom" />
          {!onMap && <ToolButton icon={X} label={t('tableStream.sketch.cancel')} isActive={false} disabled={sketch.busy} onClick={() => runInBackground(cancelSketch(app), 'Cancelling the battlemap sketch')} tooltipSide="bottom" />}
          <ToolButton
            icon={onMap ? RefreshCw : Check}
            label={sketch.busy ? t('tableStream.sketch.making') : onMap ? t('tableStream.sketch.redraw') : t('tableStream.sketch.done')}
            isActive={sketch.busy}
            disabled={sketch.busy}
            onClick={() => runInBackground(onMap ? redrawSketchMap(app) : finishSketch(app), 'Making a map of the battlemap sketch')}
            tooltipSide="bottom"
          />
        </div>
        {onMap && (
          <div className="atlas-vtt-toolbar atlas-battlemap-sketch__preview">
            <span className="atlas-battlemap-sketch__hint">{t('tableStream.sketch.preview')}</span>
            {sketch.scenePath !== '' && (
              <Button variant="outline" size="sm" disabled={sketch.busy} onClick={() => runInBackground(backToSketch(app), 'Taking the map of the battlemap sketch back')}>
                <PencilLine aria-hidden="true" />
                {t('tableStream.sketch.back')}
              </Button>
            )}
            <Button size="sm" disabled={sketch.busy} onClick={() => runInBackground(keepSketchMap(app), 'Keeping the map of the battlemap sketch')}>
              <Check aria-hidden="true" />
              {t('tableStream.sketch.keep')}
            </Button>
          </div>
        )}
        {sketch.pen === 'brush' && (
          <div className="atlas-vtt-toolbar atlas-battlemap-sketch__brushes" role="group" aria-label={t('tableStream.sketch.brush')}>
            {BRUSHES.map(({ brush, icon, label }) => (
              <span key={brush} className="atlas-battlemap-sketch__pen" style={{ '--atlas-battlemap-sketch-ink': SKETCH_BRUSH_INKS[brush] } as React.CSSProperties}>
                <ToolButton icon={icon} label={label} isActive={sketch.brush === brush && !drawsNothing(sketch.tool)} disabled={sketch.busy} onClick={() => setSketchBrush(app, brush)} tooltipSide="bottom" />
              </span>
            ))}
            {isStepsBrush(sketch.brush) && <ToolButton icon={ArrowUpDown} label={t('tableStream.sketch.descend')} isActive={sketch.descend} disabled={sketch.busy} onClick={() => setSketchDescend(app, !sketch.descend)} tooltipSide="bottom" />}
            {isStepsBrush(sketch.brush) && <ToolButton icon={RotateCw} label={t('tableStream.sketch.turn')} isActive={sketch.turn} disabled={sketch.busy} onClick={() => setSketchTurn(app, !sketch.turn)} tooltipSide="bottom" />}
          </div>
        )}
      </div>
    </TooltipProvider>
  );
}
