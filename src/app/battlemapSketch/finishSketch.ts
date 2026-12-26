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
import { SKETCH_SHEETS } from './sketchInks';
import { sketchModel } from './sketchModel';
import { discardSketch } from './sketchSession';
import { sketchStateOf } from './sketchState';
import { drawnStrokes, viewOfScene } from './sketchView';

/** The map style a sketch is drawn in: the dungeon generator's Ink. */
const SKETCH_STYLE = 'print';

/** The ids of every asset the collection holds. */
async function assetIds(assetService: AssetService, collectionId: string): Promise<Set<string>> {
  return new Set((await assetService.getAssets(collectionId)).map((asset) => asset.id));
}

/**
 * Makes the map of the sketch, to be looked at: its lines become a dungeon of one floor, which the
 * dungeon generator draws in Ink and writes as a new scene with its walls and doors; the scene
 * opens beside the sketch (and is shown to players where the sketch was). The sketch stays until
 * the map is kept (`keepSketchMap`), so the map can be taken back and the sketch changed
 * (`backToSketch`). A sketch that encloses no floor stays as it is, and the GM is told.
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
    const model = sketchModel(drawnStrokes(view), sketch.kind, SKETCH_SHEETS[sketch.size]);
    if (!model) {
      showNotice(t('tableStream.sketch.noFloor'));
      return;
    }
    const assetService = AssetService.getInstance(app);
    await assetService.initialize();
    const collectionId = collectionIdOfPath(sketch.scenePath) ?? assetService.getDefaultCollectionId();
    const before = await assetIds(assetService, collectionId);
    const result = await createDungeonScene(app, assetService, {
      name: t('tableStream.sketch.mapName'),
      request: { seed: model.seed, tags: [], floors: 1 },
      model,
      style: dungeonStyle(SKETCH_STYLE),
      view: DEFAULT_VIEW,
      collectionId,
      plain: true,
    });
    if (!result.ok) {
      showNotice(result.problem);
      return;
    }
    // What the collection holds more of now is the map: its scene and its picture, which go together when it is taken back
    const made = [...(await assetIds(assetService, collectionId))].filter((id) => !before.has(id));
    const shown = presentedSceneOf(app).get()?.filePath === sketch.scenePath && PlayerWindowService.getInstance()?.isWindowOpen() === true;
    // The pen is put down: on the map a press pans, and draws no line that would be lost
    state.setActiveTool('move');
    sketches.change({ preview: { scenePath: result.scenePath, assetIds: made } });
    if (await openCreatedScene(app, result.scenePath, result.name, { leaf: view.leaf })) {
      const next = view.tabMetaStore.getState().getTabByFilePath(result.scenePath);
      if (shown && next) await presentTab(app, view, next.id);
    }
  } catch (error) {
    console.error('[Atlas] A battlemap sketch could not be made a map', error);
    showNotice(t('tableStream.sketch.failed'));
  } finally {
    sketches.change({ busy: false });
  }
}
