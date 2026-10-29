import { useAppStore, type ProLayer } from '../../state/store';
import { Slider } from '../ui/Slider';
import { Switch } from '../ui/Switch';
import { useEffect, useState } from 'react';

const LAYERS: Array<{ key: ProLayer; label: string; hint: string }> = [
  {
    key: 'warnings',
    label: 'Warnings',
    hint: 'NWS tornado, severe thunderstorm, and flash flood warnings',
  },
  { key: 'watches', label: 'Watches', hint: 'NWS tornado and severe thunderstorm watches' },
  {
    key: 'stormReports',
    label: 'Reports',
    hint: 'SPC preliminary tornado, wind, and hail reports',
  },
  { key: 'detections', label: 'FIRMS', hint: 'NASA FIRMS VIIRS fire detections, last 24 hours' },
  { key: 'outlook', label: 'Day 1 outlook', hint: 'SPC categorical risk with CIG hatching' },
  { key: 'mesoscale', label: 'MDs', hint: 'SPC mesoscale discussions in effect' },
];

/** Meteorologist layer switches and the earthquake magnitude filter. */
export function LayerToggles() {
  const layers = useAppStore((s) => s.layers);
  const setLayer = useAppStore((s) => s.setLayer);
  const minMagnitude = useAppStore((s) => s.minMagnitude);
  const setMinMagnitude = useAppStore((s) => s.setMinMagnitude);
  // Applied on release so dragging does not refetch on every step.
  const [draft, setDraft] = useState(minMagnitude);
  // Follow outside changes (another tab, a reset) without an effect.
  const [synced, setSynced] = useState(minMagnitude);
  if (synced !== minMagnitude) {
    setSynced(minMagnitude);
    setDraft(minMagnitude);
  }
  useEffect(() => {
    if (draft === minMagnitude) return;
    const t = window.setTimeout(() => setMinMagnitude(draft), 350);
    return () => window.clearTimeout(t);
  }, [draft, minMagnitude, setMinMagnitude]);

  return (
    <section aria-label="Layers" className="flex flex-col gap-2.5">
      {/* Switch first, then its name: each pair reads as one unit in the two columns. */}
      <ul className="grid grid-cols-2 gap-x-4 gap-y-0.5">
        {LAYERS.map((l) => (
          <li key={l.key} title={l.hint}>
            <label className="flex h-9 cursor-pointer items-center gap-2.5">
              <Switch
                checked={layers[l.key]}
                onChange={(on) => setLayer(l.key, on)}
                label={l.hint}
              />
              <span className="truncate text-sm text-ink-2">{l.label}</span>
            </label>
          </li>
        ))}
      </ul>
      <Slider
        label="Quake min mag"
        min={1}
        max={6}
        step={0.5}
        value={draft}
        onChange={setDraft}
        format={(v) => v.toFixed(1)}
      />
    </section>
  );
}
