import { Activity, BookOpen, Compass, Moon, Sun } from 'lucide-react';
import { motion } from 'motion/react';
import { duration, ease } from '../../design/motion';
import { useIsDesktop } from '../../lib/hooks';
import { useAppStore, type Mode } from '../../state/store';
import { IconButton } from '../ui/IconButton';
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

  return (
    <motion.header
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: duration.slow, ease: ease.outExpo }}
      className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-3 px-gutter pt-[max(var(--spacing-gutter),env(safe-area-inset-top))]"
    >
      <div className="glass pointer-events-auto flex h-11 items-center rounded-lg pr-1 pl-3">
        <Brand compact={!desktop} />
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
