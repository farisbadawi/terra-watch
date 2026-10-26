import { Home, Minus, Plus } from 'lucide-react';
import { globeController } from '../../globe/controller';
import { initialView } from '../../lib/region';
import { IconButton } from '../ui/IconButton';

export function GlobeControls() {
  return (
    <div
      className="glass flex flex-col items-center gap-0.5 rounded-lg p-1"
      role="group"
      aria-label="Globe camera"
    >
      <IconButton
        label="Zoom in"
        shortcut="+"
        tooltipSide="left"
        onClick={() => globeController.current?.zoom(1)}
      >
        <Plus className="size-4" />
      </IconButton>
      <IconButton
        label="Zoom out"
        shortcut="-"
        tooltipSide="left"
        onClick={() => globeController.current?.zoom(-1)}
      >
        <Minus className="size-4" />
      </IconButton>
      <span className="my-0.5 h-px w-5 bg-line" aria-hidden />
      <IconButton
        label="Back to your region"
        shortcut="0"
        tooltipSide="left"
        onClick={() => globeController.current?.resetView(initialView())}
      >
        <Home className="size-4" />
      </IconButton>
    </div>
  );
}
