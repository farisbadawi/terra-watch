import { Home, Minus, Plus } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { activeCamera } from '../../globe/controller';
import { useAppStore } from '../../state/store';
import { initialView } from '../../lib/region';
import { usePrefersReducedMotion } from '../../lib/hooks';
import { cn } from '../ui/cn';
import { Tooltip } from '../ui/Tooltip';
import { MapKey } from './MapKey';
import { MapLayersButton } from '../map/MapLayersButton';

function ControlButton({
  label,
  shortcut,
  onClick,
  children,
  className,
}: {
  label: string;
  shortcut?: string;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Tooltip content={label} side="left" {...(shortcut ? { shortcut } : {})}>
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        className={cn(
          'duration-fast flex size-10 items-center justify-center text-ink-2 transition-colors hover:bg-hover hover:text-ink active:bg-active',
          className,
        )}
      >
        {children}
      </button>
    </Tooltip>
  );
}

/**
 * The compass needle points where north is on screen, live (read once per frame,
 * written straight to the DOM, so React never re-renders for it). Click to
 * face north and look straight down again.
 */
function Compass() {
  const needle = useRef<SVGSVGElement>(null);
  const reduced = usePrefersReducedMotion();
  useEffect(() => {
    let raf = 0;
    let last = '';
    const tick = () => {
      const view = activeCamera(useAppStore.getState().surface)?.cameraState();
      if (view && needle.current) {
        const key = view.north.toFixed(1);
        if (key !== last) {
          last = key;
          needle.current.style.transform = `rotate(${view.north}deg)`;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <Tooltip content="Face north" side="left" shortcut="N">
      <button
        type="button"
        aria-label="Face north and reset tilt"
        onClick={() => activeCamera(useAppStore.getState().surface)?.resetNorth(!reduced)}
        className="group duration-fast flex size-10 items-center justify-center text-ink-2 transition-colors hover:bg-hover hover:text-ink"
      >
        <svg
          ref={needle}
          viewBox="0 0 24 24"
          className="size-[22px] will-change-transform"
          aria-hidden
        >
          <circle
            cx="12"
            cy="12"
            r="10"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.25"
            strokeWidth="1.2"
          />
          <path d="M12 3.5 15 12H9Z" fill="#f0524d" />
          <path d="M12 20.5 9 12h6Z" fill="currentColor" fillOpacity="0.55" />
        </svg>
      </button>
    </Tooltip>
  );
}

/** Bottom right map controls: zoom, compass, home, the map key, and on the map, its layers. */
export function MapControls() {
  const surface = useAppStore((s) => s.surface);
  return (
    <div className="flex flex-col items-end gap-2">
      {surface === 'map' && <MapLayersButton />}
      <MapKey />
      <div
        className="glass flex flex-col overflow-hidden rounded-xl"
        role="group"
        aria-label="Globe camera"
      >
        <ControlButton
          label="Zoom in"
          shortcut="+"
          onClick={() => activeCamera(useAppStore.getState().surface)?.zoom(1)}
        >
          <Plus className="size-[18px]" />
        </ControlButton>
        <span className="mx-2.5 h-px bg-line" aria-hidden />
        <ControlButton
          label="Zoom out"
          shortcut="-"
          onClick={() => activeCamera(useAppStore.getState().surface)?.zoom(-1)}
        >
          <Minus className="size-[18px]" />
        </ControlButton>
      </div>
      <div
        className="glass flex flex-col overflow-hidden rounded-xl"
        role="group"
        aria-label="Orientation"
      >
        <Compass />
        <span className="mx-2.5 h-px bg-line" aria-hidden />
        <ControlButton
          label="Back to your region"
          shortcut="0"
          onClick={() => activeCamera(useAppStore.getState().surface)?.resetView(initialView())}
        >
          <Home className="size-[18px]" />
        </ControlButton>
      </div>
    </div>
  );
}
