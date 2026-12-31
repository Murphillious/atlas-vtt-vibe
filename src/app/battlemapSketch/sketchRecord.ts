import type { App } from 'obsidian';
import type { AtlasView } from '../atlas-view';
import { isDungeonStyleId } from '../dungeons/styleCatalog';
import { t } from '../i18n';
import { showNotice } from '../ui/notice';
import { fnv1a32 } from '../utils/hashing';
import { isRecord } from '../utils/guards';
import { isSketchBrush, isSketchPen, SKETCH_DISPLAYS, SKETCH_KINDS, type SketchStroke } from './sketchInks';
import { takePen } from './sketchSession';
import { sketchStateOf, type RunningSketch } from './sketchState';

/**
 * A kept map's sketch, kept with the plugin's own files by the map scene's path: what the map is
 * and the lines it was made of, so more can be drawn on it later and the map drawn anew. A map
 * that was moved or renamed has none; nothing but this feature reads these files.
 */
type SketchRecord = Pick<RunningSketch, 'kind' | 'look' | 'display' | 'grid'> & { strokes: SketchStroke[] };

const folderOf = (app: App): string => `${app.vault.configDir}/plugins/atlas-vtt/sketches`;
const fileOf = (app: App, scenePath: string): string => `${folderOf(app)}/${fnv1a32(scenePath).toString(16)}.json`;

/** Keeps the sketch a map was made of, for `resumeSketch`. */
export async function saveSketchRecord(app: App, scenePath: string, sketch: RunningSketch, strokes: readonly SketchStroke[]): Promise<void> {
  const record: SketchRecord & { scene: string } = { scene: scenePath, kind: sketch.kind, look: sketch.look, display: sketch.display, grid: sketch.grid, strokes: [...strokes] };
  const { adapter } = app.vault;
  if (!(await adapter.exists(folderOf(app)))) await adapter.mkdir(folderOf(app));
  await adapter.write(fileOf(app, scenePath), JSON.stringify(record));
}

function strokeOf(value: unknown): SketchStroke | null {
  if (!isRecord(value) || !isSketchPen(value.pen) || !Array.isArray(value.points)) return null;
  const points = value.points.filter((p): p is { x: number; y: number } => isRecord(p) && typeof p.x === 'number' && typeof p.y === 'number').map((p) => ({ x: p.x, y: p.y }));
  return { pen: value.pen, points, ...(isSketchBrush(value.brush) && { brush: value.brush }), ...(value.cells === true && { cells: true as const }), ...(value.flip === true && { flip: true as const }), ...(value.turn === true && { turn: true as const }) };
}

async function readSketchRecord(app: App, scenePath: string): Promise<SketchRecord | null> {
  const { adapter } = app.vault;
  if (!(await adapter.exists(fileOf(app, scenePath)))) return null;
  const value: unknown = JSON.parse(await adapter.read(fileOf(app, scenePath)));
  if (!isRecord(value) || value.scene !== scenePath || !Array.isArray(value.strokes) || typeof value.grid !== 'number') return null;
  const kind = SKETCH_KINDS.find((each) => each === value.kind);
  const display = SKETCH_DISPLAYS.find((each) => each === value.display);
  if (!kind || !display || !isDungeonStyleId(value.look)) return null;
  return { kind, look: value.look, display, grid: value.grid, strokes: value.strokes.flatMap((each) => strokeOf(each) ?? []) };
}

/**
 * Takes up the sketch of the map shown, a map made of a sketch and kept: the pen is in hand on the
 * map again, and what is drawn joins the lines it was made of when the map is drawn anew. The GM
 * is told where the scene shown was not made of a sketch, or a sketch is under way already.
 */
export async function resumeSketch(app: App, view: AtlasView | null): Promise<void> {
  const sketches = sketchStateOf(app);
  if (sketches.get()) {
    showNotice(t('tableStream.sketch.running'));
    return;
  }
  const shown = view?.getStore().getState();
  const scenePath = shown?.mapLoaded ? shown.mapPath : null;
  try {
    const record = !view || !scenePath ? null : await readSketchRecord(app, scenePath);
    if (!view || !scenePath || !record) {
      showNotice(t('tableStream.sketch.noRecord'));
      return;
    }
    const before = view.getStore().getState();
    const sketch: RunningSketch = {
      scenePath: '', sheetPath: '', kind: record.kind, look: record.look, display: record.display, grid: record.grid,
      pen: 'brush', brush: 'foliage', tool: 'free', eraseWhole: true, descend: false, turn: false, busy: false,
      // The kept map is no asset of this sketch: drawing it anew leaves it be
      preview: { scenePath, assetIds: [], strokes: record.strokes },
      before: { drawTool: before.drawTool, tool: before.activeTool },
    };
    sketches.set(sketch);
    takePen(app, sketch);
  } catch (error) {
    console.error('[Atlas] A kept battlemap sketch could not be taken up', error);
    showNotice(t('tableStream.sketch.noRecord'));
  }
}
