import type { App } from 'obsidian';
import { createDungeonScene } from '../dungeons/scene/createDungeonScene';
import { DEFAULT_VIEW } from '../dungeons/style';
import { dungeonStyle } from '../dungeons/styleCatalog';
import { t } from '../i18n';
import { openCreatedScene } from '../import/openCreatedScene';
import { collectionIdOfPath } from '../services/assetPaths';
import { AssetService } from '../services/AssetService';
import { presentTab } from '../services/PlayerWindowPresenter';
import { PlayerWindowService } from '../services/PlayerWindowService';
import { presentedSceneOf } from '../services/presentedScene';
import { showNotice } from '../ui/notice';
import type { AtlasView } from '../atlas-view';
import { REFRESH_ASSETS } from '../services/assetEvents';
import { sketchMapCellPx, sketchSheet, type SketchStroke } from './sketchInks';
import { sketchModel } from './sketchModel';
import { discardSketch, takePen } from './sketchSession';
import { sketchStateOf, type RunningSketch } from './sketchState';
import { drawnStrokes, viewOfScene, viewShowing } from './sketchView';

/** The ids of every asset the collection holds. */
async function assetIds(assetService: AssetService, collectionId: string): Promise<Set<string>> {
  return new Set((await assetService.getAssets(collectionId)).map((asset) => asset.id));
}

/**
 * Writes the map of `strokes` as a new scene in the sketch's theme and look and opens it in `view`
 * (shown to players where `shown`). What the collection holds more of afterwards is the map: its
 * scene and its picture, which go together when it is taken back. Null, with the GM told, where
 * the lines enclose no floor or the scene could not be written.
 */
async function writeSketchMap(app: App, view: AtlasView, sketch: RunningSketch, strokes: readonly SketchStroke[], near: string, shown: boolean): Promise<NonNullable<RunningSketch['preview']> | null> {
  const sheet = sketchSheet(sketch.display, sketch.grid);
  const model = sketchModel(strokes, sketch.kind, sheet);
  if (!model) {
    showNotice(t('tableStream.sketch.noFloor'));
    return null;
  }
  const assetService = AssetService.getInstance(app);
  await assetService.initialize();
  const collectionId = collectionIdOfPath(near) ?? assetService.getDefaultCollectionId();
  const before = await assetIds(assetService, collectionId);
  const result = await createDungeonScene(app, assetService, {
    name: t('tableStream.sketch.mapName'),
    request: { seed: model.seed, tags: [], floors: 1 },
    model,
    style: dungeonStyle(sketch.look),
    view: DEFAULT_VIEW,
    collectionId,
    plain: true,
    pxPerCell: sketchMapCellPx(sheet),
  });
  if (!result.ok) {
    showNotice(result.problem);
    return null;
  }
  const made = [...(await assetIds(assetService, collectionId))].filter((id) => !before.has(id));
  // The pen is put down while the scene changes: a press that lands meanwhile draws no line that would be lost
  view.getStore().getState().setActiveTool('move');
  if (await openCreatedScene(app, result.scenePath, result.name, { leaf: view.leaf })) {
    const next = view.tabMetaStore.getState().getTabByFilePath(result.scenePath);
    if (shown && next) await presentTab(app, view, next.id);
  }
  return { scenePath: result.scenePath, assetIds: made, strokes };
}

const isPresented = (app: App, scenePath: string): boolean => presentedSceneOf(app).get()?.filePath === scenePath && PlayerWindowService.getInstance()?.isWindowOpen() === true;

/**
 * Makes the map of the sketch: its lines become a dungeon of one floor, which the dungeon
 * generator draws in the chosen look and writes as a new scene with its walls and doors; the scene
 * opens beside the sketch (and is shown to players where the sketch was), with the pen still in
 * hand, so more can be drawn on the map itself (`redrawSketchMap`). The sketch stays until the map
 * is kept (`keepSketchMap`), so the map can be taken back and the sketch changed (`backToSketch`).
 * A sketch that encloses no floor stays as it is, and the GM is told.
 */
export async function finishSketch(app: App): Promise<void> {
  const sketches = sketchStateOf(app);
  const sketch = sketches.get();
  if (!sketch || sketch.busy || sketch.preview) return;
  const view = viewOfScene(app, sketch.scenePath);
  const tab = view?.tabMetaStore.getState().getTabByFilePath(sketch.scenePath);
  if (!view || !tab) {
    showNotice(t('tableStream.sketch.sheetClosed'));
    await discardSketch(app);
    return;
  }
  sketches.change({ busy: true });
  try {
    await view.switchToTab(tab.id);
    const state = view.getStore().getState();
    if (!state.mapLoaded || state.mapPath !== sketch.scenePath) throw new Error('The sketch scene is not shown');
    const preview = await writeSketchMap(app, view, sketch, drawnStrokes(view), sketch.scenePath, isPresented(app, sketch.scenePath));
    if (!preview) return;
    sketches.change({ preview });
    const now = sketches.get();
    if (now) takePen(app, now);
  } catch (error) {
    console.error('[Atlas] A battlemap sketch could not be made a map', error);
    showNotice(t('tableStream.sketch.failed'));
  } finally {
    sketches.change({ busy: false });
  }
}

/**
 * Draws the sketch's map anew with what was drawn on it since it was made, in the theme and look
 * chosen now: the lines on the map join those it was made of, the new map takes its place, and the
 * one before goes to the trash with its picture. A map that was kept before and taken up again is
 * left as it is, since it may hold what the GM put on it; the new one opens beside it.
 */
export async function redrawSketchMap(app: App): Promise<void> {
  const sketches = sketchStateOf(app);
  const sketch = sketches.get();
  const old = sketch?.preview;
  if (!sketch || !old || sketch.busy) return;
  const view = viewShowing(app, old.scenePath);
  if (!view) return;
  sketches.change({ busy: true });
  try {
    const preview = await writeSketchMap(app, view, sketch, [...old.strokes, ...drawnStrokes(view)], old.scenePath, isPresented(app, old.scenePath));
    if (!preview) return;
    if (old.assetIds.length > 0) await AssetService.getInstance(app).deleteAssets(old.assetIds);
    app.workspace.trigger(REFRESH_ASSETS);
    sketches.change({ preview });
    const now = sketches.get();
    if (now) takePen(app, now);
  } catch (error) {
    console.error('[Atlas] The map of a battlemap sketch could not be drawn anew', error);
    showNotice(t('tableStream.sketch.failed'));
  } finally {
    sketches.change({ busy: false });
  }
}
