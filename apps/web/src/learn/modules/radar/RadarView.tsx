import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { cn } from '../../../components/ui/cn';
import { gateIndex, type Box, type PolarField } from './field';
import { fitView, RadarRenderer, unproject, type View } from './render';
import { bearingText, formatValue, valueHint } from './labels';
import type { Product } from './science';

export interface RadarPointer {
  type: 'down' | 'move' | 'up' | 'leave';
  /** km east and north of the radar. */
  x: number;
  y: number;
  /** CSS pixels from the top left of the view. */
  px: number;
  py: number;
  view: View;
  event: ReactPointerEvent<HTMLElement>;
}

interface RadarViewProps {
  field: PolarField;
  /** Pass field.version after each sweep so the view knows to redraw. */
  version: number;
  product: Product;
  /** Region to keep in view, km from the radar. */
  roi: Box;
  /** What the picture shows right now, for screen readers. */
  label: string;
  aspect?: number;
  /** Aspect on phones, when it should differ. */
  narrowAspect?: number;
  /** Fill the parent instead of keeping an aspect ratio. */
  fill?: boolean;
  highlight?: readonly [number, number] | null;
  dimAll?: boolean;
  /** SVG drawn over the radar in CSS pixels. */
  overlay?: (view: View) => ReactNode;
  /** HTML positioned over the radar, in CSS pixels. */
  htmlOverlay?: (view: View) => ReactNode;
  /** HTML pinned over the radar: chips, buttons. */
  children?: ReactNode;
  /** Show the value under the pointer, like a radar app's cursor readout. */
  probe?: boolean;
  /** Just the data, rings, and county lines: no labels. For small insets. */
  bare?: boolean;
  /** Announce label changes. Off for views that change many times a second. */
  live?: boolean;
  onPointer?: (p: RadarPointer) => void;
  className?: string;
  style?: CSSProperties;
  cursor?: string;
}

/**
 * A radar display: the canvas, the map, rings, and any overlay. Sizes itself
 * to its box and redraws only when the data, product, or highlight changes.
 */
export function RadarView({
  field,
  version,
  product,
  roi,
  label,
  aspect = 16 / 10,
  narrowAspect,
  fill,
  highlight,
  dimAll,
  overlay,
  htmlOverlay,
  children,
  probe = true,
  bare = false,
  live = false,
  onPointer,
  className,
  style,
  cursor,
}: RadarViewProps) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<RadarRenderer | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [hover, setHover] = useState<{ px: number; py: number; x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => {
      const w = Math.round(el.clientWidth);
      const h = Math.round(el.clientHeight);
      if (w < 2 || h < 2) return;
      setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const view = size ? fitView(roi, size.w, size.h) : null;
  const viewKey = view ? `${view.cx},${view.cy},${view.k},${view.w},${view.h}` : '';

  // Draw after layout, coalesced to one frame.
  useEffect(() => {
    const c = canvas.current;
    if (!c || !view) return;
    if (!renderer.current) renderer.current = new RadarRenderer(c);
    const r = renderer.current;
    const id = requestAnimationFrame(() => {
      r.configure(view, window.devicePixelRatio || 1, field, bare);
      r.draw(field, { product, highlight, dimAll });
    });
    return () => cancelAnimationFrame(id);
    // viewKey stands in for the view object, which is rebuilt every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [field, version, product, highlight?.[0], highlight?.[1], dimAll, viewKey, bare]);

  const send = (type: RadarPointer['type'], e: ReactPointerEvent<HTMLElement>) => {
    const el = wrap.current;
    if (!view || !el) return;
    const rect = el.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const [x, y] = unproject(view, px, py);
    if (probe && e.pointerType !== 'touch') {
      setHover(type === 'leave' ? null : { px, py, x, y });
    }
    onPointer?.({ type, x, y, px, py, view, event: e });
  };

  const gi = hover ? gateIndex(field, hover.x, hover.y) : -1;
  const value = gi >= 0 ? field[product][gi]! : Number.NaN;

  return (
    <figure
      className={cn(
        'm-0 w-full overflow-hidden rounded-xl bg-[#0e1014] select-none',
        onPointer && 'touch-none',
        fill
          ? 'absolute inset-0 h-full'
          : 'relative [aspect-ratio:var(--aspect)] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08),0_10px_30px_-12px_rgb(0_0_0/0.6)] max-sm:[aspect-ratio:var(--narrow-aspect)]',
        className,
      )}
      style={
        {
          '--aspect': String(aspect),
          '--narrow-aspect': String(narrowAspect ?? aspect),
          cursor,
          ...style,
        } as CSSProperties
      }
      onPointerDown={(e) => send('down', e)}
      onPointerMove={(e) => send('move', e)}
      onPointerUp={(e) => send('up', e)}
      onPointerCancel={(e) => send('up', e)}
      onPointerLeave={(e) => send('leave', e)}
    >
      <div ref={wrap} role="img" aria-label={label} className="absolute inset-0">
        <canvas ref={canvas} className="absolute inset-0 block h-full w-full" aria-hidden />
        {view && overlay && (
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
            viewBox={`0 0 ${view.w} ${view.h}`}
            aria-hidden
          >
            {overlay(view)}
          </svg>
        )}
      </div>
      {view && htmlOverlay && (
        <div className="pointer-events-none absolute inset-0">{htmlOverlay(view)}</div>
      )}
      {hover && view && (
        <div
          className="pointer-events-none absolute z-10 rounded-md bg-[rgb(8_9_12/0.88)] px-2 py-1 text-2xs whitespace-nowrap text-white shadow-[0_0_0_1px_rgb(255_255_255/0.12),0_6px_18px_-6px_rgb(0_0_0/0.7)] backdrop-blur"
          style={{
            left: Math.max(4, Math.min(hover.px + 14, view.w - 160)),
            top: Math.max(4, hover.py - 38),
          }}
          aria-hidden
        >
          <span className="num font-semibold">{formatValue(product, value)}</span>
          {valueHint(product, value) && (
            <span className="text-white/65"> · {valueHint(product, value)}</span>
          )}
          <span className="block text-white/55">{bearingText(hover.x, hover.y)} of the radar</span>
        </div>
      )}
      {children && <div className="pointer-events-none absolute inset-0">{children}</div>}
      {live && (
        <figcaption className="sr-only" aria-live="polite">
          {label}
        </figcaption>
      )}
    </figure>
  );
}
