import { MotionConfig } from 'motion/react';
import { useEffect, useState } from 'react';
import { Fact } from '../../kit';
import type { LearnModuleProps } from '../../types';
import { DebrisSection } from './DebrisSection';
import { GameSection } from './GameSection';
import { GrowthSection } from './GrowthSection';
import { ReflectivitySection } from './ReflectivitySection';
import { parseFocus, SECTIONS, type SectionId } from './science';
import { TogetherSection } from './TogetherSection';
import { VelocitySection } from './VelocitySection';

const indexOf = (id: SectionId) => SECTIONS.findIndex((s) => s.id === id);

function scrollTo(id: SectionId, smooth: boolean) {
  document
    .getElementById(`radar-${id}`)
    ?.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
}

export default function RadarModule({ focus }: LearnModuleProps) {
  const [initial] = useState(() => parseFocus(focus));

  // Opened on a topic: go straight to its section.
  useEffect(() => {
    const section = initial.section;
    if (!section || section === 'reflectivity') return;
    const id = requestAnimationFrame(() => scrollTo(section, false));
    return () => cancelAnimationFrame(id);
  }, [initial.section]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex flex-col gap-12">
        <div className="flex flex-col gap-4">
          <p className="max-w-3xl text-base leading-relaxed text-pretty text-ink-2">
            You have seen it in the weather app: blobs of green, yellow, red, and purple sliding
            across the map. Meteorologists read that same picture, plus two more views most apps
            leave out, to find the rotation inside a storm, sometimes before a tornado even touches
            down. Every image here is simulated, but drawn the way a real NWS radar would see it:
            beam by beam, with the real color tables.
          </p>
          <nav aria-label="Parts of this lesson">
            <ol className="flex flex-wrap gap-1.5">
              {SECTIONS.map((s, i) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() =>
                      scrollTo(s.id, !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
                    }
                    className="inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-1.5 text-xs font-medium text-ink-2 shadow-hairline transition-colors hover:bg-hover hover:text-ink"
                  >
                    <span className="num inline-flex size-4.5 items-center justify-center rounded-full bg-active text-2xs text-ink">
                      {i + 1}
                    </span>
                    {s.short}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        </div>

        <ReflectivitySection id="reflectivity" index={indexOf('reflectivity')} />
        <GrowthSection id="growth" index={indexOf('growth')} initialMinute={initial.minute} />
        <VelocitySection id="velocity" index={indexOf('velocity')} />
        <DebrisSection id="debris" index={indexOf('debris')} />
        <TogetherSection id="together" index={indexOf('together')} />
        <GameSection id="game" index={indexOf('game')} />

        <Fact title="Terra Watch is not a warning system" tone="warn">
          Everything on this page is a teaching simulation. Real radar is messier, and reading it
          well takes years of training. When storms threaten, rely on Tornado Warnings from the
          National Weather Service, NOAA Weather Radio, Wireless Emergency Alerts on your phone, and
          local media.
        </Fact>
      </div>
    </MotionConfig>
  );
}
