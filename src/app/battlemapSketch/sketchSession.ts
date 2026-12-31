import type { App } from 'obsidian';
import { View } from 'obsidian';
import { isAtlasView } from '../atlasViewType';
import { t } from '../i18n';
import { IMAGE_PRESETS, optimizeBitmap } from '../imageProcessing/imageProcessing';
import { openCreatedScene } from '../import/openCreatedScene';
import { mapSceneFile, writeMapScene } from '../import/writeMapScene';
import { collectionIdOfPath } from '../services/assetPaths';
import { REFRESH_ASSETS } from '../services/assetEvents';
import { AssetService } from '../services/AssetService';
import { AssetThumbnailService, THUMBNAIL_SPEC } from '../services/AssetThumbnailService';
import { presentTab } from '../services/PlayerWindowPresenter';
import { PlayerWindowService } from '../services/PlayerWindowService';
import { showNotice } from '../ui/notice';
import type { DungeonStyleId } from '../dungeons/styleCatalog';
import { drawsNothing, isStepsBrush, SKETCH_GRID, TURNED_SIZE, sketchCellPx, sketchInk, steppedGrid, type SketchBrush, type SketchDisplay, type SketchKind, type SketchPen, type SketchTool } from './sketchInks';
import { sketchPaper } from './sketchPaper';
import { drawnScene, sketchStateOf, type RunningSketch } from './sketchState';
import { drawnStrokes, viewOfScene, viewShowing } from './sketchView';

/** The sheet a sketch starts on. */
const START_DISPLAY: SketchDisplay = '55';

/** The collection a sketch's scenes go to: the one of the scene the GM is on, else the default one. */
function collectionFor(app: App, assetService: AssetService): string {
  const active = app.workspace.getActiveViewOfType(View);
  const mapPath = isAtlasView(active) ? active.getStore().getState().mapPath : null;
  return collectionIdOfPath(mapPath) ?? assetService.getDefaultCollectionId();
}

/** The Draw tool's mode each sketch tool is: a circle is its ellipse held to even sides, and Move its Select mode, in which a press takes a line and a drag moves it. */
const DRAW_MODE = { free: 'pen', line: 'line', square: 'rectangle', circle: 'ellipse', cells: 'pen', move: 'select', eraser: 'eraser' } as const;

/**
 * How a sketch's line looks. Paint by squares is a broad see-through line; steps that lead down are
 * dashed, and steps turned across their mark a thick line: these are what say so on the sheet,
 * where a line's ink says the rest (`drawnStrokes`).
 */
export function sketchLook(sketch: Pick<RunningSketch, 'pen' | 'brush' | 'tool' | 'descend' | 'turn'>): { size: 'm' | 'l' | 'xl'; seeThrough: boolean; dash: 'dashed' | null } {
  const steps = sketch.pen === 'brush' && isStepsBrush(sketch.brush);
  const dash = steps && sketch.descend ? 'dashed' as const : null;
  return sketch.tool === 'cells' ? { size: 'xl', seeThrough: true, dash } : { size: steps && sketch.turn ? TURNED_SIZE : 'm', seeThrough: false, dash };
}

/** The Draw tool as the sketch's, on the scene it is drawn on now: a plain line, straight line, square or circle in the pen's ink, which players see, its Select mode, or its eraser taking whole lines or what it passes over. */
export function takePen(app: App, sketch: Pick<RunningSketch, 'scenePath' | 'preview' | 'pen' | 'brush' | 'tool' | 'eraseWhole' | 'descend' | 'turn'>): void {
  const state = viewOfScene(app, drawnScene(sketch))?.getStore().getState();
  if (!state) return;
  state.setDrawTool({ mode: DRAW_MODE[sketch.tool], color: sketchInk(sketch.pen, sketch.brush), ...sketchLook(sketch), players: true, layer: 'above', ends: null, curved: false, fill: null, eraseWhole: sketch.eraseWhole });
  // A circle is the ellipse with even sides: the Constrain switch, which a finger has no key for
  state.setToolSwitch('drawConstrain', sketch.tool === 'circle');
  if (sketch.tool !== 'move') state.clearSelection();
  state.setActiveTool('draw');
}

/** Shows the players the scene at `scenePath` where a player window is open; opens none. */
export async function presentWhereShown(app: App, scenePath: string): Promise<void> {
  if (PlayerWindowService.getInstance()?.isWindowOpen() !== true) return;
  const view = viewOfScene(app, scenePath);
  const tab = view?.tabMetaStore.getState().getTabByFilePath(scenePath);
  if (view && tab) await presentTab(app, view, tab.id);
}

/**
 * Starts a battlemap sketch: a scratch scene on a 16:9 sheet is made and opened (and shown to
 * players where a player window is open), with the Draw tool as the wall pen. One sketch runs at a time.
 */
export async function startSketch(app: App): Promise<void> {
  const sketches = sketchStateOf(app);
  if (sketches.get()) {
    showNotice(t('tableStream.sketch.running'));
    return;
  }
  try {
    const assetService = AssetService.getInstance(app);
    await assetService.initialize();
    const collectionId = collectionFor(app, assetService);
    const collection = await assetService.getCollection(collectionId);
    if (!collection) throw new Error(`Collection "${collectionId}" is gone`);
    const settings = assetService.getCollectionSettings(collection.id);
    const image = await optimizeBitmap(sketchPaper(), IMAGE_PRESETS.map, { thumbnail: THUMBNAIL_SPEC });
    let sheetPath = '';
    const written = await writeMapScene({ app, assetService, thumbnails: AssetThumbnailService.getInstance(app, assetService) }, {
      collection,
      baseName: t('tableStream.sketch.sheetName'),
      maps: [{ image, name: (scene) => scene }],
      content: (paths) => mapSceneFile(settings, sheetPath = paths[0]!, { grid: { size: sketchCellPx(START_DISPLAY, SKETCH_GRID.start), offsetX: 0, offsetY: 0, visible: true }, walls: {}, lights: {}, lighting: { enabled: false, ambient: 1 } }),
    });
    if (!written.ok) throw new Error(written.problem);
    app.workspace.trigger(REFRESH_ASSETS);
    if (!(await openCreatedScene(app, written.scenePath, written.name))) return;
    const before = viewOfScene(app, written.scenePath)?.getStore().getState();
    const sketch: RunningSketch = { scenePath: written.scenePath, sheetPath, kind: 'cavern', look: 'print', display: START_DISPLAY, grid: SKETCH_GRID.start, pen: 'wall', brush: 'foliage', tool: 'free', eraseWhole: true, descend: false, turn: false, busy: false, preview: null, before: before ? { drawTool: before.drawTool, tool: before.activeTool } : null };
    sketches.set(sketch);
    takePen(app, sketch);
    await presentWhereShown(app, written.scenePath);
  } catch (error) {
    console.error('[Atlas] A battlemap sketch could not be started', error);
    showNotice(t('tableStream.sketch.startFailed'));
  }
}

/** What the map is, and the look it is drawn in: also for a map already made, which is then drawn anew in it. */
export function setSketchKind(app: App, kind: SketchKind): void {
  sketchStateOf(app).change({ kind });
}

export function setSketchLook(app: App, look: DungeonStyleId): void {
  sketchStateOf(app).change({ look });
}

/**
 * Gives the sheet the squares of another display or square size. The lines stay where they are on
 * it and are read by the new squares, so a sketch can be made finer or coarser after it was drawn.
 */
function setSketchSheet(app: App, display: SketchDisplay, grid: number): void {
  const sketches = sketchStateOf(app);
  const sketch = sketches.get();
  if (!sketch || sketch.busy || sketch.preview || (sketch.display === display && sketch.grid === grid)) return;
  const state = viewShowing(app, sketch.scenePath)?.getStore().getState();
  if (!state?.grid) return;
  state.setGrid({ ...state.grid, size: sketchCellPx(display, grid) });
  sketches.change({ display, grid });
}

/** Makes the map for another display: the sheet fills it with squares of the size they have. */
export function setSketchDisplay(app: App, display: SketchDisplay): void {
  const sketch = sketchStateOf(app).get();
  if (sketch) setSketchSheet(app, display, sketch.grid);
}

/** Makes the squares a quarter inch larger (`by` 1) or smaller (-1) on the display. */
export function stepSketchGrid(app: App, by: 1 | -1): void {
  const sketch = sketchStateOf(app).get();
  if (sketch) setSketchSheet(app, sketch.display, steppedGrid(sketch.grid, by));
}

/** Changes what is in hand, in the GM's Draw tool and for the table alike; nothing while a map is being made. */
function takeUp(app: App, changes: Partial<Pick<RunningSketch, 'pen' | 'brush' | 'tool' | 'eraseWhole' | 'descend' | 'turn'>>): void {
  const sketches = sketchStateOf(app);
  if (!sketches.get() || sketches.get()?.busy) return;
  sketches.change(changes);
  const sketch = sketches.get();
  if (sketch) takePen(app, sketch);
}

/** The tool a pen is taken up with: an ink is picked to draw with, so the eraser or Move is put down. */
function drawingTool(app: App): { tool?: SketchTool } {
  const tool = sketchStateOf(app).get()?.tool;
  return tool !== undefined && drawsNothing(tool) ? { tool: 'free' } : {};
}

/** Takes another pen. */
export function setSketchPen(app: App, pen: SketchPen): void {
  takeUp(app, { pen, ...drawingTool(app) });
}

/** Takes the brush pen with `brush` in it. */
export function setSketchBrush(app: App, brush: SketchBrush): void {
  takeUp(app, { brush, pen: 'brush', ...drawingTool(app) });
}

/** Takes another way to draw, or the eraser. */
export function setSketchTool(app: App, tool: SketchTool): void {
  takeUp(app, { tool });
}

/** Whether the eraser takes the whole line it touches, or rubs out only what it passes over. */
export function setSketchEraseWhole(app: App, eraseWhole: boolean): void {
  takeUp(app, { eraseWhole });
}

/** Whether steps drawn from now lead down the way they are drawn. */
export function setSketchDescend(app: App, descend: boolean): void {
  takeUp(app, { descend });
}

/** Whether steps drawn from now run across the shorter side of their mark. */
export function setSketchTurn(app: App, turn: boolean): void {
  takeUp(app, { turn });
}

/** Takes the last line back, whoever drew it: of the sketch on its sheet, or of what was drawn on its map since that was made. */
export function undoSketchStroke(app: App): void {
  const sketch = sketchStateOf(app).get();
  const view = sketch && !sketch.busy ? viewShowing(app, drawnScene(sketch)) : null;
  const last = view ? drawnStrokes(view).pop() : undefined;
  if (view && last) view.getStore().getState().removeObjects([last.id]);
}

/**
 * Ends the sketch: the Draw tool is the GM's again and the scratch scene goes to the trash with
 * its sheet (Atlas closes a deleted scene's tab itself). A map that was made of it stays.
 */
export async function discardSketch(app: App): Promise<void> {
  const sketches = sketchStateOf(app);
  const sketch = sketches.get();
  if (!sketch) return;
  sketches.set(null);
  const state = viewOfScene(app, drawnScene(sketch))?.getStore().getState();
  if (state && sketch.before) {
    state.setDrawTool(sketch.before.drawTool);
    state.setToolSwitch('drawConstrain', false);
    state.setActiveTool(sketch.before.tool === 'draw' ? 'move' : sketch.before.tool);
  }
  // A kept map taken up again has no sheet to remove
  if (sketch.scenePath === '') return;
  try {
    const assetService = AssetService.getInstance(app);
    const assets = await assetService.getAssets(collectionIdOfPath(sketch.scenePath) ?? undefined);
    const ids = assets.filter((asset) => (asset.type === 'scene' && asset.data?.mapPath === sketch.scenePath) || (asset.type === 'map' && asset.mapFilePath === sketch.sheetPath)).map((asset) => asset.id);
    if (ids.length > 0) await assetService.deleteAssets(ids);
    app.workspace.trigger(REFRESH_ASSETS);
  } catch (error) {
    console.error('[Atlas] A battlemap sketch\'s scratch scene could not be removed', error);
  }
}

/** Cancels the sketch; nothing of it stays. */
export async function cancelSketch(app: App): Promise<void> {
  if (sketchStateOf(app).get()?.busy) return;
  await discardSketch(app);
}
