import { AlertTriangle, CheckCircle2, CloudLightning, Siren, type LucideIcon } from 'lucide-react';
import type { Tone } from './verdict';

/** Status colors carry the tone; every use also has an icon and words. */
export const TONE: Record<Tone, { color: string; icon: LucideIcon; label: string }> = {
  calm: { color: 'var(--color-status-ok)', icon: CheckCircle2, label: 'All quiet' },
  info: { color: 'var(--color-ink-2)', icon: CloudLightning, label: 'Worth knowing' },
  watch: { color: 'var(--color-status-warn)', icon: AlertTriangle, label: 'Be prepared' },
  act: { color: 'var(--color-status-serious)', icon: AlertTriangle, label: 'Act now' },
  danger: { color: 'var(--color-status-critical)', icon: Siren, label: 'Take shelter' },
};

export const tint = (color: string, pct: number) =>
  `color-mix(in oklab, ${color} ${pct}%, transparent)`;
