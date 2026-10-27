import { Search } from 'lucide-react';
import { useAppStore } from '../../state/store';
import { Kbd } from '../ui/Kbd';

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** Looks and behaves like a search field; opens the command palette. */
export function SearchField({ className = '' }: { className?: string }) {
  const setPaletteOpen = useAppStore((s) => s.setPaletteOpen);
  return (
    <button
      type="button"
      onClick={() => setPaletteOpen(true)}
      aria-keyshortcuts="Meta+K Control+K /"
      className={`group duration-fast flex h-10 w-full items-center gap-2.5 rounded-lg bg-surface-raised px-3 text-left text-sm text-ink-3 shadow-[inset_0_0_0_1px_var(--color-line)] transition-[background-color,box-shadow] hover:bg-hover hover:shadow-[inset_0_0_0_1px_var(--color-line-strong)] ${className}`}
    >
      <Search className="size-4 shrink-0" aria-hidden />
      <span className="flex-1 truncate">Search places, events, and layers</span>
      <Kbd className="opacity-80 group-hover:opacity-100">{mac ? '⌘K' : 'Ctrl K'}</Kbd>
    </button>
  );
}
