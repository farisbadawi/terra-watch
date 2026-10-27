import { Check, MoveHorizontal, X } from 'lucide-react';
import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { cn } from '../../../components/ui/cn';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Fact } from '../../kit';
import { extremes, measureCouplet, supercellFeatures } from './field';
import { RadarView } from './RadarView';
import { project, type View } from './render';
import {
  CC_CLASS_COPY,
  ccColor,
  classifyCouplet,
  isDebrisSignature,
  rotationalVelocity,
  type CcClass,
  type Product,
  type SectionId,
} from './science';
import { HOOK_ROI, newStormField, stormAt, sweepStorm } from './storm';
import { PRODUCT_NAME } from './labels';
import { Chip, ScaleBar, SectionHeader } from './ui';

type Moment = 'before' | 'after';
const MINUTE: Record<Moment, number> = { before: 34, after: 40 };

const MOMENT_OPTIONS = [
  { value: 'before', label: 'Minute 34' },
  { value: 'after', label: 'Minute 40' },
] as const satisfies readonly { value: Moment; label: string }[];

const LEFT_OPTIONS = [
  { value: 'dbz', label: 'Reflectivity' },
  { value: 'vel', label: 'Velocity' },
] as const satisfies readonly { value: Product; label: string }[];

const CLASS_ORDER: CcClass[] = ['uniform', 'mixed', 'non-weather'];
const CLASS_SWATCH: Record<CcClass, string> = {
  uniform: 'linear-gradient(90deg, #c23a8e, #f6def4)',
  mixed: 'linear-gradient(90deg, #a3e63a, #f6e43c, #f5a032, #ec4a2c, #b8203e)',
  'non-weather': 'linear-gradient(90deg, #1c2aa0, #2a6ff0, #45b8f2, #3dd36a)',
};

const rgb = (c: readonly [number, number, number] | null) =>
  c ? `rgb(${c.join(' ')})` : 'transparent';

export function DebrisSection({ id, index }: { id: SectionId; index: number }) {
  const [moment, setMoment] = useState<Moment>('after');
  const [left, setLeft] = useState<Product>('dbz');
  const [split, setSplit] = useState(0.4);
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const field = useMemo(() => newStormField(), []);
  const minute = MINUTE[moment];
  const version = useMemo(() => {
    sweepStorm(field, minute);
    return field.version;
  }, [field, minute]);

  const t = supercellFeatures(stormAt(minute)).tornado;
  const check = useMemo(() => {
    const cc = extremes(field, 'cc', t[0], t[1], 1.3, 40).min;
    const dbz = extremes(field, 'dbz', t[0], t[1], 1).max;
    const c = measureCouplet(field, t[0], t[1], 1.8);
    const vr = rotationalVelocity(c.inbound, c.outbound);
    const kind = classifyCouplet(vr, c.separationKm, Math.hypot(t[0], t[1]));
    return { cc, dbz, vr, kind, debris: isDebrisSignature(cc, dbz, kind) };
    // version tracks the sweep that filled the field.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version]);

  const setFromX = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r) return;
    setSplit(Math.max(0.04, Math.min(0.96, (clientX - r.left) / r.width)));
  };
  const onDown = (e: PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragging.current = true;
  };
  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (dragging.current) setFromX(e.clientX);
  };
  const onKey = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 0.15 : 0.05;
    if (e.key === 'ArrowLeft') setSplit((s) => Math.max(0.04, s - step));
    else if (e.key === 'ArrowRight') setSplit((s) => Math.min(0.96, s + step));
    else if (e.key === 'Home') setSplit(0.04);
    else if (e.key === 'End') setSplit(0.96);
    else return;
    e.preventDefault();
  };

  const story =
    moment === 'after'
      ? `Minute 40. A hook echo with a ball of strong echo at its tip, a tight velocity couplet, and a small area of very low CC, about ${check.cc.toFixed(2)}, right on top of both: a tornado debris signature.`
      : `Minute 34. The hook and a tightening couplet are there, but CC stays high, around ${check.cc.toFixed(2)} or more, where the echo is solid: no debris yet.`;

  const ring = (view: View) => {
    const [x, y] = project(view, t[0], t[1]);
    return (
      <circle
        cx={x}
        cy={y}
        r={1.6 / view.k}
        fill="none"
        stroke="white"
        strokeOpacity={0.85}
        strokeWidth={1.4}
        strokeDasharray="4 3"
      />
    );
  };

  return (
    <section id={`radar-${id}`} aria-labelledby={`radar-${id}-title`} className="scroll-mt-4">
      <SectionHeader id={id} index={index} title="When the radar sees debris">
        Since an upgrade around 2012, NWS radars send pulses in two directions at once, flat and
        upright. Comparing the two returns gives{' '}
        <strong className="font-semibold text-ink">correlation coefficient</strong>, or CC: how
        alike the targets are. Raindrops all look alike, so CC sits near 1. Leaves, insulation, and
        other debris tumble in every shape and size, so CC drops. Drag the divider across the hook.
      </SectionHeader>

      <div className="mt-5 grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div>
          <div
            ref={box}
            className="relative [aspect-ratio:16/10] w-full overflow-hidden rounded-xl bg-[#0e1014] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08),0_10px_30px_-12px_rgb(0_0_0/0.6)] max-sm:[aspect-ratio:1]"
          >
            <RadarView
              fill
              live
              field={field}
              version={version}
              product={left}
              roi={HOOK_ROI}
              label={`${PRODUCT_NAME[left]} on the left. ${story}`}
              overlay={ring}
            />
            <RadarView
              fill
              field={field}
              version={version}
              product="cc"
              roi={HOOK_ROI}
              label="Correlation coefficient on the right."
              overlay={ring}
              style={{ clipPath: `inset(0 0 0 ${split * 100}%)` }}
            />
            <div className="pointer-events-none absolute inset-0 flex items-start justify-between p-3">
              <Chip>{PRODUCT_NAME[left]}</Chip>
              <Chip>CC</Chip>
            </div>
            <div
              className="pointer-events-none absolute inset-y-0 w-px bg-white/85 shadow-[0_0_0_1px_rgb(0_0_0/0.35)]"
              style={{ left: `${split * 100}%` }}
            />
            <button
              type="button"
              role="slider"
              aria-label="Divider between the two views"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(split * 100)}
              aria-valuetext={`${Math.round(split * 100)} percent ${PRODUCT_NAME[left].toLowerCase()}`}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={() => (dragging.current = false)}
              onPointerCancel={() => (dragging.current = false)}
              onKeyDown={onKey}
              className="absolute bottom-3 flex size-10 -translate-x-1/2 cursor-ew-resize touch-none items-center justify-center rounded-full bg-white text-[#0b0c0f] shadow-[0_4px_16px_rgb(0_0_0/0.55)]"
              style={{ left: `${split * 100}%` }}
            >
              <MoveHorizontal className="size-4" aria-hidden />
            </button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <ScaleBar product={left} />
            <ScaleBar product="cc" />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <SegmentedControl
              value={moment}
              onChange={setMoment}
              options={MOMENT_OPTIONS}
              label="Moment in the storm"
              size="sm"
            />
            <SegmentedControl
              value={left}
              onChange={setLeft}
              options={LEFT_OPTIONS}
              label="Left side shows"
              size="sm"
            />
          </div>
          <p className="mt-2 text-xs text-ink-3" aria-live="polite">
            {moment === 'after'
              ? 'Minute 40: the tornado has been on the ground for a few minutes.'
              : 'Minute 34: the storm is rotating hard, but nothing is lofting debris yet.'}
          </p>
        </div>

        <aside className="flex flex-col gap-4">
          <div>
            <p className="label">Reading CC</p>
            <ul className="mt-2 flex flex-col gap-2">
              {CLASS_ORDER.map((c) => (
                <li key={c} className="flex items-start gap-3">
                  <span
                    aria-hidden
                    className="mt-0.5 h-5 w-8 shrink-0 rounded-[5px]"
                    style={{ background: CLASS_SWATCH[c] }}
                  />
                  <span className="min-w-0 text-sm">
                    <span className="font-medium text-ink">{CC_CLASS_COPY[c].title}</span>{' '}
                    <span className="num text-ink-3">{CC_CLASS_COPY[c].range}</span>
                    <span className="block text-xs text-ink-3">{CC_CLASS_COPY[c].examples}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div
            className={cn(
              'rounded-lg p-3.5 shadow-hairline',
              check.debris ? 'bg-status-critical/10' : 'bg-surface-raised',
            )}
          >
            <p className="text-sm font-semibold text-ink">The debris check, at the dashed circle</p>
            <ul className="mt-2 flex flex-col gap-1.5 text-sm">
              <CheckRow ok={check.cc < 0.8} label="CC drops sharply, typically under 0.8">
                <span className="num inline-flex items-center gap-1.5">
                  <span
                    className="size-2 rounded-full"
                    style={{ background: rgb(ccColor(check.cc)) }}
                  />
                  {check.cc.toFixed(2)}
                </span>
              </CheckRow>
              <CheckRow ok={check.kind === 'tight'} label="On a tight couplet">
                <span className="num">{Math.round(check.vr)} kt</span>
              </CheckRow>
              <CheckRow ok={check.dbz >= 40} label="In echo of 40 dBZ or more">
                <span className="num">{Math.round(check.dbz)} dBZ</span>
              </CheckRow>
            </ul>
            <p className="mt-3 text-sm text-ink-2" aria-live="polite">
              <span className="font-semibold text-ink">
                {check.debris ? 'Debris signature. ' : 'No debris signature. '}
              </span>
              {check.debris
                ? 'All three line up: a tornado is on the ground, throwing debris high enough for the beam to hit it.'
                : 'The storm can still be dangerous, and a warning may already be out. Radar just cannot confirm a tornado yet.'}
            </p>
          </div>
        </aside>
      </div>

      <div className="mt-6 grid gap-3 md:grid-cols-3">
        <Fact title="It confirms, it does not predict">
          JetStream is blunt: CC can confirm a tornado, but it cannot see one coming. By the time
          debris shows, the tornado is already doing damage. That is why warnings go out on the
          couplet first.
        </Fact>
        <Fact title="It has to be lofted into the beam">
          A CC drop only appears if debris is thrown high enough for the beam to sample. NWS
          Louisville notes the signature is less obvious for weaker tornadoes and storms far from
          the radar.
        </Fact>
        <Fact title="Why it must sit on the couplet">
          Hail lowers CC too, into the moderate range, and so do bugs and birds. Only a CC drop
          right on top of a strong couplet counts. If they are not together, a tornado cannot be
          confirmed.
        </Fact>
      </div>
    </section>
  );
}

function CheckRow({
  ok,
  label,
  children,
}: {
  ok: boolean;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-2">
      {ok ? (
        <Check className="size-4 shrink-0 text-status-ok" aria-label="Yes" />
      ) : (
        <X className="size-4 shrink-0 text-ink-3" aria-label="No" />
      )}
      <span className={cn('flex-1', ok ? 'text-ink' : 'text-ink-3')}>{label}</span>
      <span className="text-xs text-ink-2">{children}</span>
    </li>
  );
}
