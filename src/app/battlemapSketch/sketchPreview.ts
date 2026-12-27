import type { App } from 'obsidian';
import { t } from '../i18n';
import { REFRESH_ASSETS } from '../services/assetEvents';
import { AssetService } from '../services/AssetService';
import { presentedSceneOf } from '../services/presentedScene';
import { showNotice } from '../ui/notice';
import { discardSketch, presentWhereShown, takePen } from './sketchSession';
import { saveSketchRecord } from './sketchRecord';
import { sketchStateOf } from './sketchState';
import { viewOfScene } from './sketchView';

/**
 * Takes the map back that was made of the sketch: the sketch is shown again (to players too, where
 * they were shown the map) with its pen in hand, and the map's scene goes to the trash with its
 * picture, so the sketch can be changed and its map made anew.
 */
export async function backToSketch(app: App): Promise<void> {
  const sketches = sketchStateOf(app);
  const sketch = sketches.get();
  const preview = sketch?.preview;
  if (!sketch || !preview || sketch.busy || sketch.scenePath === '') return;
  const view = viewOfScene(app, sketch.scenePath);
  const tab = view?.tabMetaStore.getState().getTabByFilePath(sketch.scenePath);
  if (!view || !tab) {
    // Without its sheet there is no sketch to go back to: the map is what is left of it
    showNotice(t('tableStream.sketch.sheetClosed'));
    await discardSketch(app);
    return;
  }
  sketches.change({ busy: true });
  try {
    const shown = presentedSceneOf(app).get()?.filePath === preview.scenePath;
    await view.switchToTab(tab.id);
    if (shown) await presentWhereShown(app, sketch.scenePath);
    if (preview.assetIds.length > 0) await AssetService.getInstance(app).deleteAssets(preview.assetIds);
    app.workspace.trigger(REFRESH_ASSETS);
    sketches.change({ preview: null });
    takePen(app, { ...sketch, preview: null });
  } catch (error) {
    console.error('[Atlas] The map of a battlemap sketch could not be taken back', error);
    showNotice(t('tableStream.sketch.backFailed'));
  } finally {
    sketches.change({ busy: false });
  }
}

/**
 * Keeps the map that was made of the sketch: the sketch ends and its scratch scene goes. What was
 * drawn on the map and not yet made part of it stays on it as drawings. The sketch is kept with
 * the map (`saveSketchRecord`), so it can be taken up again.
 */
export async function keepSketchMap(app: App): Promise<void> {
  const sketch = sketchStateOf(app).get();
  if (!sketch?.preview || sketch.busy) return;
  try {
    await saveSketchRecord(app, sketch.preview.scenePath, sketch, sketch.preview.strokes);
  } catch (error) {
    console.error('[Atlas] A battlemap sketch could not be kept with its map', error);
  }
  await discardSketch(app);
  showNotice(t('tableStream.sketch.kept'));
}
