import { Activity, BookOpen, Compass, Moon, Search, Sun } from 'lucide-react';
import { motion } from 'motion/react';
import { duration, ease } from '../../design/motion';
import { useIsDesktop } from '../../lib/hooks';
import { useAppStore, type Mode } from '../../state/store';
import { IconButton } from '../ui/IconButton';
import { Kbd } from '../ui/Kbd';
import { SegmentedControl } from '../ui/SegmentedControl';
import { AboutMenu } from './AboutMenu';
import { Brand } from './Brand';
import { StatusMenu } from './StatusMenu';

const MODES = [
  {
    value: 'explorer',
    label: (
      <>
        <Compass className="size-3.5" aria-hidden />
        Explorer
      </>
    ),
    ariaLabel: 'Explorer mode',
  },
  {
    value: 'meteorologist',
    label: (
      <>
        <Activity className="size-3.5" aria-hidden />
        Meteorologist
      </>
    ),
    ariaLabel: 'Meteorologist mode',
  },
] as const;

const MODES_COMPACT = [
  {
    value: 'explorer',
    label: <Compass className="size-4" aria-hidden />,
    ariaLabel: 'Explorer mode',
  },
  {
    value: 'meteorologist',
    label: <Activity className="size-4" aria-hidden />,
    ariaLabel: 'Meteorologist mode',
  },
] as const;

export function TopBar() {
  const desktop = useIsDesktop();
  const mode = useAppStore((s) => s.mode);
  const setMode = useAppStore((s) => s.setMode);
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const setLearnHubOpen = useAppStore((s) => s.setLearnHubOpen);
  const setPaletteOpen = useAppStore((s) => s.setPaletteOpen);
  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <motion.header
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: duration.slow, ease: ease.outExpo }}
      className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 px-gutter pt-[max(var(--spacing-gutter),env(safe-area-inset-top))]"
    >
      <div className="glass pointer-events-auto flex h-11 items-center gap-1 rounded-lg pr-1 pl-3">
        <Brand compact={!desktop} />
        {desktop && (
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Search places, events, layers, and lessons"
            aria-keyshortcuts="Meta+K Control+K /"
            className="duration-fast ml-2 flex h-8 items-center gap-2 rounded-md bg-surface-raised pr-1.5 pl-2.5 text-sm text-ink-3 shadow-hairline transition-colors hover:bg-hover hover:text-ink-2"
          >
            <Search className="size-3.5" aria-hidden />
            <span className="pr-6">Search</span>
            <Kbd>{mac ? '⌘K' : 'Ctrl K'}</Kbd>
          </button>
        )}
      </div>

      <div className="glass pointer-events-auto flex h-11 items-center rounded-lg px-1.5">
        <SegmentedControl<Mode>
          label="Interface mode"
          value={mode}
          onChange={setMode}
          options={desktop ? MODES : MODES_COMPACT}
        />
      </div>

      <div className="glass pointer-events-auto flex h-11 items-center gap-0.5 rounded-lg px-1">
        <StatusMenu compact={!desktop} />
        {!desktop && (
          <IconButton label="Search" onClick={() => setPaletteOpen(true)}>
            <Search className="size-4" />
          </IconButton>
        )}
        <IconButton
          label="Learn: interactive explainers"
          shortcut="L"
          onClick={() => setLearnHubOpen(true)}
        >
          <BookOpen className="size-4" />
        </IconButton>
        <IconButton
          label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          shortcut="T"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        >
          {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </IconButton>
        <AboutMenu />
      </div>
    </motion.header>
  );
}
