import { Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { useAppStore } from '../state/store';
import { cn } from '../components/ui/cn';
import { Tooltip } from '../components/ui/Tooltip';
import { moduleForConcept } from './registry';
import type { ConceptKey } from './types';

interface ConceptChipProps {
  concept: ConceptKey;
  /** Value to open the explainer on, e.g. 'EF3'. */
  focus?: string;
  children: ReactNode;
  /** Tooltip question, e.g. "What does EF3 mean?" */
  question?: string;
  className?: string;
}

/**
 * Any scale value in the app (EF3, Category 4, M6.5) can be a doorway into
 * an interactive explainer. Renders plain text when no module covers it yet.
 */
export function ConceptChip({ concept, focus, children, question, className }: ConceptChipProps) {
  const openLearn = useAppStore((s) => s.openLearn);
  const def = moduleForConcept(concept);
  if (!def) return <span className={className}>{children}</span>;
  return (
    <Tooltip content={question ?? `Learn: ${def.title}`} side="top">
      <button
        type="button"
        onClick={() => openLearn(def.id, focus)}
        className={cn(
          'group -mx-1 inline-flex items-center gap-1 rounded-[6px] px-1 text-inherit underline decoration-accent-line decoration-dotted underline-offset-[3px] transition-colors hover:bg-accent-soft hover:decoration-accent',
          className,
        )}
      >
        {children}
        <Sparkles
          className="size-3 text-accent-text opacity-70 transition-opacity group-hover:opacity-100"
          aria-hidden
        />
      </button>
    </Tooltip>
  );
}
