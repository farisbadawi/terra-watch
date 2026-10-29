import { BookOpen, CloudLightning, Moon, Sun } from 'lucide-react';
import { motion } from 'motion/react';
import { duration, ease } from '../../design/motion';
import { useAppStore } from '../../state/store';
import { useStormCheck } from '../stormcheck/store';
import { IconButton } from '../ui/IconButton';
import { AboutMenu } from './AboutMenu';
import { StatusMenu } from './StatusMenu';

/** Top right: data status, Learn, theme, about. One quiet group, not a row of islands. */
export function Toolbar({
  compact = false,
  className = '',
}: {
  compact?: boolean;
  className?: string;
}) {
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const setLearnHubOpen = useAppStore((s) => s.setLearnHubOpen);
  const stormOpen = useStormCheck((s) => s.open);
  const setStormOpen = useStormCheck((s) => s.setOpen);
  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: duration.slow, ease: ease.outExpo }}
      className={`glass pointer-events-auto flex h-11 items-center gap-0.5 rounded-xl px-1 ${className}`}
    >
      <StatusMenu compact={compact} />
      <span className="mx-0.5 h-5 w-px bg-line" aria-hidden />
      {compact ? (
        <IconButton
          label="Storm check: is a storm coming?"
          shortcut="S"
          aria-pressed={stormOpen}
          onClick={() => setStormOpen(!stormOpen)}
          className={stormOpen ? 'bg-active text-ink' : ''}
        >
          <CloudLightning className="size-4" />
        </IconButton>
      ) : (
        <button
          type="button"
          onClick={() => setStormOpen(!stormOpen)}
          aria-pressed={stormOpen}
          aria-keyshortcuts="S"
          className={`duration-fast flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium transition-colors hover:bg-hover hover:text-ink ${stormOpen ? 'bg-active text-ink' : 'text-ink-2'}`}
        >
          <CloudLightning className="size-4" aria-hidden />
          Storm check
        </button>
      )}
      {compact ? (
        <IconButton
          label="Learn: interactive explainers"
          shortcut="L"
          onClick={() => setLearnHubOpen(true)}
        >
          <BookOpen className="size-4" />
        </IconButton>
      ) : (
        <button
          type="button"
          onClick={() => setLearnHubOpen(true)}
          aria-keyshortcuts="L"
          className="duration-fast flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
        >
          <BookOpen className="size-4" aria-hidden />
          Learn
        </button>
      )}
      <IconButton
        label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        shortcut="T"
        onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      >
        {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
      </IconButton>
      <AboutMenu />
    </motion.div>
  );
}
