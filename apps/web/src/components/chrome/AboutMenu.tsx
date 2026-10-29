import { SOURCES } from '@terra/shared';
import { ExternalLink, Info } from 'lucide-react';
import { Kbd } from '../ui/Kbd';
import { Popover } from '../ui/Popover';
import { Tooltip } from '../ui/Tooltip';

const SHORTCUTS: Array<[string, string]> = [
  ['1 / 2', 'Explorer or Meteorologist mode'],
  ['M / G', 'Flat map or globe'],
  ['N', 'Face north'],
  ['J / K', 'Next or previous event'],
  ['Cmd K or /', 'Search places, events, and layers'],
  ['Esc', 'Close the event panel'],
  ['+ / -', 'Zoom in or out'],
  ['0', 'Back to your region'],
  ['T', 'Toggle light and dark theme'],
  ['L', 'Open Learn'],
  ['Arrows', 'Rotate the globe (when focused)'],
];

export function AboutMenu() {
  return (
    <Popover
      label="About Terra Watch"
      className="max-h-[min(70vh,560px)] w-[min(92vw,380px)] overflow-y-auto p-4"
      trigger={(props) => (
        <Tooltip content="About and data sources">
          <button
            type="button"
            aria-label="About and data sources"
            {...props}
            className="duration-fast inline-flex size-9 items-center justify-center rounded-md text-ink-2 transition-colors hover:bg-hover hover:text-ink"
          >
            <Info className="size-4" />
          </button>
        </Tooltip>
      )}
    >
      <h2 className="text-md font-semibold tracking-tight text-ink">Terra Watch</h2>
      <p className="mt-1.5 text-sm text-ink-2">
        A live view of natural hazards around the planet, built on data published by official
        monitoring agencies.
      </p>
      <div className="mt-3 rounded-md bg-status-warn/10 p-3 text-sm text-ink-2 shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-status-warn)_30%,transparent)]">
        <strong className="font-semibold text-ink">Not an official warning service.</strong> For
        safety decisions, follow your local emergency authorities and national warning services.
      </div>

      <h3 className="label mt-5">Data and imagery</h3>
      <ul className="mt-2 flex flex-col gap-2.5">
        {/* Esri only appears when the deployment has turned it on with a key. */}
        {Object.values(SOURCES)
          .filter((s) => s.id !== 'esri' || Boolean(import.meta.env.VITE_ESRI_API_KEY))
          .map((s) => (
            <li key={s.id} className="text-xs text-ink-3">
              <a
                href={s.homepage}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sm font-medium text-ink hover:text-accent-text"
              >
                {s.name}
                <ExternalLink className="size-3" aria-hidden />
              </a>
              <span className="block">{s.attribution}</span>
              <span className="block">License: {s.license}</span>
            </li>
          ))}
      </ul>

      <h3 className="label mt-5">Keyboard</h3>
      <dl className="mt-2 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 text-sm">
        {SHORTCUTS.map(([keys, action]) => (
          <div key={keys} className="contents">
            <dt>
              <Kbd>{keys}</Kbd>
            </dt>
            <dd className="text-ink-2">{action}</dd>
          </div>
        ))}
      </dl>
    </Popover>
  );
}
