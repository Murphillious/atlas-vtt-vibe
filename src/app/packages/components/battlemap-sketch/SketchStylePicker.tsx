import React, { useCallback, useMemo, useState } from 'react';
import type { App } from 'obsidian';
import { ChevronDown } from 'lucide-react';
import type { DungeonStyleId } from '../../../dungeons/styleCatalog';
import { DungeonWorkerClient } from '../../../dungeons/worker/DungeonWorkerClient';
import { cn } from '../../../../utils/cn';
import { StyleGallery, styleName, useThumbnailSize } from '../dungeon-generator/StyleGallery';
import { useStyleThumbnails } from '../dungeon-generator/useStyleThumbnails';
import { DropdownMenu } from '../primitives/DropdownMenu';

interface SketchStylePickerProps {
  app: App;
  value: DungeonStyleId;
  onChange: (look: DungeonStyleId) => void;
  /** Id of the visible label beside the picker. */
  labelledBy: string;
  disabled: boolean;
}

/** The gallery's cards, mounted only while the picker is open: nothing is drawn for a picker never opened. */
function StyleCards({ app, value, onChange }: Pick<SketchStylePickerProps, 'app' | 'value' | 'onChange'>): React.ReactElement {
  const client = useMemo(() => DungeonWorkerClient.forApp(app), [app]);
  const [art, setArt] = useState<HTMLSpanElement | null>(null);
  const { pictures } = useStyleThumbnails(client, useThumbnailSize(art), value, 0);
  return <StyleGallery value={value} thumbnails={pictures} onChange={onChange} onArt={setArt} />;
}

/**
 * The sketch bar's choice of map style: the chosen style's name, and under it the generator's own
 * style gallery, each style drawn on the sample dungeon with its name on the picture. A press on
 * a card chooses it and closes the picker; the arrow keys choose and leave it open.
 */
export function SketchStylePicker({ app, value, onChange, labelledBy, disabled }: SketchStylePickerProps): React.ReactElement {
  const [open, setOpen] = useState(false);
  const toggle = useCallback((): void => setOpen((before) => !before), []);
  const pressed = (event: React.MouseEvent<HTMLDivElement>): void => {
    if ((event.target as Element).closest('[role="radio"]')) setOpen(false);
  };
  return (
    <DropdownMenu
      isOpen={open && !disabled}
      onToggle={toggle}
      label={styleName(value)}
      className="atlas-select"
      menuClassName="atlas-battlemap-sketch__styles"
      // The wrapper around the trigger takes the click.
      triggerButton={
        <button type="button" aria-labelledby={labelledBy} aria-haspopup="true" aria-expanded={open && !disabled} disabled={disabled}
          className={cn('atlas-select-trigger', open && 'atlas-open')}>
          <span className="atlas-select-value">{styleName(value)}</span>
          <ChevronDown aria-hidden="true" className={cn('atlas-select-chevron', open && 'atlas-rotated')} />
        </button>
      }
    >
      <div onClick={pressed}>
        <StyleCards app={app} value={value} onChange={onChange} />
      </div>
    </DropdownMenu>
  );
}
