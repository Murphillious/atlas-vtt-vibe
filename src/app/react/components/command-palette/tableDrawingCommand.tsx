import { Pencil } from 'lucide-react';
import { useStore } from 'zustand';
import { t } from '../../../i18n';
import { PlayerWindowService } from '../../../services/PlayerWindowService';
import { playerWindowStore } from '../../../stores/playerWindowStore';
import { showNotice } from '../../../ui/notice';
import type { CommandOption } from './types';

/** The palette's way to let players draw on the player window, and to stop it. */
export function useTableDrawingCommand(): CommandOption {
  const isActive = useStore(playerWindowStore, (state) => state.tableDrawing);
  return {
    id: 'table-drawing',
    icon: <Pencil />,
    label: t('palette.tableDrawing'),
    section: 'mode',
    isToggle: true,
    isActive,
    action: () => {
      const service = PlayerWindowService.getInstance();
      if (service?.isWindowOpen()) service.toggleTableDrawing();
      else showNotice(t('palette.noPlayerWindow'));
    },
  };
}
