// @vitest-environment jsdom
/**
 * Atlas Vibe before 0.25 moved tokens on the player window by `touchMovesTokens` alone. Atlas 0.25 moves them by
 * `playersMoveTokens`: a vault that had the old switch on goes on moving tokens, until the GM chooses otherwise.
 */
import { describe, expect, it } from 'vitest';
import { App } from 'obsidian';
import { SettingsService } from '../../../src/app/services/SettingsService';
import { memoryPluginData } from '../../mocks/pluginData';

async function read(localPlayerView: Record<string, unknown> | undefined): Promise<{ settings: SettingsService; stored: () => Record<string, unknown> }> {
  const data = memoryPluginData(localPlayerView === undefined ? null : { localPlayerView });
  const settings = new SettingsService(new App(), undefined, data);
  await settings.initialize();
  return { settings, stored: () => (data.stored() as { localPlayerView: Record<string, unknown> }).localPlayerView };
}

describe('the switch Atlas Vibe moved tokens on the player window by', () => {
  it('lets players go on moving tokens where it was on, and every token they see as before', async () => {
    const { settings } = await read({ touchMovesTokens: true });
    expect(settings.get('localPlayerView')).toMatchObject({ playersMoveTokens: true, touchMovesTokens: true });
  });

  it('allows nothing where it was off or never set', async () => {
    expect((await read({ touchMovesTokens: false })).settings.get('localPlayerView').playersMoveTokens).toBeUndefined();
    expect((await read(undefined)).settings.get('localPlayerView').playersMoveTokens).toBeUndefined();
  });

  it('gives way to what the GM chose since, and is kept in the file under its own name', async () => {
    expect((await read({ touchMovesTokens: true, playersMoveTokens: false })).settings.get('localPlayerView').playersMoveTokens).toBe(false);

    const { settings, stored } = await read({ touchMovesTokens: true });
    settings.set('localPlayerView', { playersMoveTokens: false });
    await settings.saveSettingsNow();
    expect(settings.get('localPlayerView').playersMoveTokens).toBe(false);
    expect(stored()).toMatchObject({ touchMovesTokens: true, playersMoveTokens: false });
  });
});
