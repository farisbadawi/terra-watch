import type { HazardEvent, PictogramId } from '@terra/shared';
import { PICTOGRAMS, PICTOGRAM_GRID } from '../design/pictograms';
import type { PointStyle } from './layers/HtmlPointLayer';

const INK = '#0b0c0f';
/** Heavier than in panels: inside a disc the glyph is small and dark on a bright color. */
const MARKER_STROKE = 2.2;
const svgCache = new Map<string, string>();

/** A pictogram as an inline SVG string (same paths as the interface icons). */
export function pictogramSvg(id: PictogramId, color = INK): string {
  const key = `${id}:${color}`;
  const hit = svgCache.get(key);
  if (hit) return hit;
  const parts = PICTOGRAMS[id]
    .map((p) =>
      p.fill
        ? `<path d="${p.d}" fill="${color}"/>`
        : `<path d="${p.d}" fill="none" stroke="${color}" stroke-width="${MARKER_STROKE}" stroke-linecap="round" stroke-linejoin="round"/>`,
    )
    .join('');
  const svg = `<svg viewBox="0 0 ${PICTOGRAM_GRID} ${PICTOGRAM_GRID}" aria-hidden="true" focusable="false">${parts}</svg>`;
  svgCache.set(key, svg);
  return svg;
}

/** Compact count label: "7", "48", "120", "1.2k". */
export function clusterLabel(count: number): string {
  if (count < 100) return String(count);
  if (count < 1000) return String(Math.round(count / 10) * 10);
  return `${(count / 1000).toFixed(count < 10_000 ? 1 : 0)}k`;
}

/**
 * DOM for one hazard marker: the same element on the globe and on the map, so
 * both surfaces look identical. CSS (app.css, .tw-m) does every visual state.
 */
export function markerElement(
  event: HazardEvent,
  style: PointStyle,
  state: { selected?: boolean; hovered?: boolean } = {},
) {
  const el = document.createElement('div');
  el.className = `tw-m tw-${style.tier}`;
  if (style.live) el.classList.add('is-live');
  if (style.severe) el.classList.add('is-severe');
  if (style.spin) el.classList.add(style.spin > 0 ? 'spin-ccw' : 'spin-cw');
  if (state.selected) el.classList.add('is-selected');
  if (state.hovered) el.classList.add('is-hover');
  el.style.setProperty('--c', style.color);
  el.style.setProperty('--d', `${style.size}px`);
  if (style.opacity < 1) el.style.setProperty('--o', String(Math.max(0.55, style.opacity)));
  el.innerHTML =
    style.tier === 'badge'
      ? `<span class="tw-body"><span class="tw-disc">${pictogramSvg(style.glyph)}</span></span>`
      : `<span class="tw-body"><span class="tw-disc"></span></span>`;
  el.setAttribute('aria-label', event.title);
  if (style.label) {
    const span = document.createElement('span');
    span.className = 'tw-label';
    span.textContent = style.label;
    el.appendChild(span);
  }
  return el;
}

/** A cluster disc with its count. */
export function clusterElement(count: number, color: string): { el: HTMLElement; size: number } {
  const size = 20 + Math.min(12, Math.log2(count) * 2.4);
  const el = document.createElement('div');
  el.className = 'tw-m tw-cluster';
  el.style.setProperty('--c', color);
  el.style.setProperty('--d', `${size}px`);
  el.innerHTML = `<span class="tw-body"><span class="tw-disc">${clusterLabel(count)}</span></span>`;
  el.setAttribute('aria-label', `${count} events`);
  return { el, size };
}

/** Calls `onTap` for a press and release that barely moved (a drag of the map is not a tap). */
export function onTap(el: HTMLElement, onTapped: () => void) {
  el.addEventListener('pointerdown', (down) => {
    if (down.button !== 0) return;
    const up = (e: PointerEvent) => {
      window.removeEventListener('pointerup', up, true);
      // Generous on purpose: a trackpad click often moves a few pixels.
      if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) <= 10) onTapped();
    };
    window.addEventListener('pointerup', up, true);
  });
}
