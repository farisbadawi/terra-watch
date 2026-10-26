import { Check, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { ease } from '../../design/motion';
import { cn } from '../../components/ui/cn';
import { recordQuiz } from '../progress';
import type { QuizQuestion } from '../types';

/** One question at a time, instant feedback, always with the reason. */
export function QuickCheck({
  moduleId,
  questions,
}: {
  moduleId: string;
  questions: QuizQuestion[];
}) {
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const q = questions[index];
  if (!q) return null;
  const answered = picked != null;

  const choose = (i: number) => {
    if (answered) return;
    setPicked(i);
    recordQuiz(`${moduleId}:${index}`, i === q.answer);
  };

  return (
    <section
      aria-labelledby={`${moduleId}-quiz`}
      className="rounded-xl bg-surface-raised p-4 shadow-hairline"
    >
      <div className="flex items-center justify-between">
        <h3 id={`${moduleId}-quiz`} className="label">
          Quick check{' '}
          {questions.length > 1 && (
            <span className="num">
              {index + 1} / {questions.length}
            </span>
          )}
        </h3>
      </div>
      <p className="mt-2 text-sm font-medium text-ink">{q.prompt}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {q.options.map((option, i) => {
          const correct = i === q.answer;
          const chosen = picked === i;
          return (
            <button
              key={option}
              type="button"
              disabled={answered && !chosen && !correct}
              onClick={() => choose(i)}
              className={cn(
                'duration-fast flex items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm shadow-hairline transition-colors',
                !answered && 'text-ink-2 hover:bg-hover hover:text-ink',
                answered &&
                  correct &&
                  'bg-status-ok/12 text-ink shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-status-ok)_45%,transparent)]',
                answered &&
                  chosen &&
                  !correct &&
                  'bg-status-critical/12 text-ink shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-status-critical)_45%,transparent)]',
                answered && !chosen && !correct && 'opacity-50',
              )}
            >
              {option}
              {answered && correct && (
                <Check className="size-4 shrink-0 text-status-ok" aria-label="Correct answer" />
              )}
              {answered && chosen && !correct && (
                <X className="size-4 shrink-0 text-status-critical" aria-label="Your answer" />
              )}
            </button>
          );
        })}
      </div>
      <AnimatePresence>
        {answered && (
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: ease.outExpo }}
            className="mt-3 flex items-start justify-between gap-3"
          >
            <p className="text-sm text-ink-2" role="status">
              <span className="font-semibold text-ink">
                {picked === q.answer ? 'Right. ' : 'Not quite. '}
              </span>
              {q.explanation}
            </p>
            {index < questions.length - 1 && (
              <button
                type="button"
                onClick={() => {
                  setIndex(index + 1);
                  setPicked(null);
                }}
                className="shrink-0 rounded-md px-3 py-1.5 text-xs font-medium text-accent-text hover:bg-accent-soft"
              >
                Next question
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
