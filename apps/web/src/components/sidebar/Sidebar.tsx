import { ShieldAlert } from 'lucide-react';
import { useAppStore } from '../../state/store';
import { Brand } from '../chrome/Brand';
import { useVisibleEvents } from '../events/useVisibleEvents';
import { Briefing } from './Briefing';
import { CategoryBar } from './CategoryBar';
import { EventList } from './EventList';
import { LayersSection } from './LayersSection';
import { ModeMenu } from './ModeMenu';
import { SearchField } from './SearchField';
import { cn } from '../ui/cn';

/** The disclaimer. Always on screen, never loud. */
export function Disclaimer({
  className = '',
  short = false,
}: {
  className?: string;
  short?: boolean;
}) {
  return (
    <p className={cn('flex items-start gap-2 text-xs leading-snug text-ink-3', className)}>
      <ShieldAlert className="mt-px size-3.5 shrink-0 text-status-warn" aria-hidden />
      <span>
        <span className="text-ink-2">Not an official warning service.</span>{' '}
        {short
          ? 'Follow local authorities.'
          : 'For safety decisions, follow your local authorities.'}
      </span>
    </p>
  );
}

/** The hazard explorer: what is on the map, what is happening, and every event. Shared by desktop and mobile. */
export function SidebarBody({ compact = false }: { compact?: boolean }) {
  const pro = useAppStore((s) => s.mode === 'meteorologist');
  const events = useVisibleEvents();
  return (
    <>
      <div className="shrink-0 px-2">
        <CategoryBar withOther={pro} />
      </div>
      {pro ? (
        <div className="shrink-0 px-3 pt-2">
          <LayersSection />
        </div>
      ) : (
        !compact && (
          <div className="mx-2 mt-2.5 shrink-0 border-t border-line px-0 pt-3">
            <Briefing events={events} />
          </div>
        )
      )}
      <div className="mx-4 mt-2.5 h-px shrink-0 bg-line" aria-hidden />
      <EventList className="flex-1" />
    </>
  );
}

export function Sidebar() {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 flex-col gap-3 px-4 pt-4 pb-3">
        <div className="flex items-center justify-between gap-2">
          <Brand />
          <ModeMenu />
        </div>
        <SearchField />
      </header>
      <SidebarBody />
      <footer className="shrink-0 border-t border-line px-4 py-3">
        <Disclaimer />
      </footer>
    </div>
  );
}
