import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { CATEGORY_LABELS, type BriefPoint } from '../../shared/types.ts';
import {
  copyTextToClipboard,
  formatPlainTextQuestions,
  getOrderedOpenQuestions,
} from '../lib/briefHelpers.ts';

interface ClientQuestionsSectionProps {
  points: BriefPoint[];
}

export function ClientQuestionsSection({ points }: ClientQuestionsSectionProps) {
  const [showAll, setShowAll] = useState(false);
  const [copiedState, setCopiedState] = useState<'idle' | 'copied' | 'error'>('idle');

  const questions = getOrderedOpenQuestions(points);
  const visibleQuestions = showAll ? questions : questions.slice(0, 5);
  const hasMore = questions.length > 5;

  const handleCopyQuestions = async () => {
    const text = formatPlainTextQuestions(questions);
    const ok = await copyTextToClipboard(text);
    setCopiedState(ok ? 'copied' : 'error');
    window.setTimeout(() => setCopiedState('idle'), 2400);
  };

  return (
    <section
      id="questions-section"
      className="scroll-mt-24 pt-12 border-t border-line"
    >
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">
            Questions for the client
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Ordered by scope and features, then deadline and budget, then
            content, then design.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyQuestions}
          className="inline-flex min-h-[40px] self-start sm:self-auto items-center gap-2 rounded-md border border-line-strong bg-surface px-4 py-2 text-xs font-medium text-ink whitespace-nowrap shrink-0 hover:bg-surface-muted transition-colors"
        >
          {copiedState === 'copied' ? (
            <>
              <Check className="h-3.5 w-3.5 text-confirmed" aria-hidden="true" />
              <span>Questions copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {copiedState === 'error' ? 'Copy failed' : 'Copy questions'}
              </span>
            </>
          )}
        </button>
      </div>

      <div className="rounded-lg border border-line bg-surface">
        {questions.length === 0 ? (
          <div className="px-5 py-8 text-sm text-ink-muted">
            All key points are confirmed. There are no open questions for the
            client right now.
          </div>
        ) : (
          <>
            <ol className="divide-y divide-line" aria-label="Client questions">
              {visibleQuestions.map((q, index) => (
                <li
                  key={q.id}
                  className="flex flex-col sm:flex-row sm:items-start gap-2 sm:gap-4 px-5 py-4"
                >
                  <span className="font-mono text-xs font-medium text-ink-subtle tabular-nums sm:w-6 sm:pt-0.5 shrink-0">
                    {index + 1}.
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs mb-1">
                      <span
                        className={`font-semibold ${
                          q.status === 'Unclear' ? 'text-unclear' : 'text-missing'
                        }`}
                      >
                        {q.status}
                      </span>
                      <span aria-hidden="true" className="text-line-strong">
                        ·
                      </span>
                      <span className="font-medium text-ink-muted">
                        {CATEGORY_LABELS[q.category]}
                      </span>
                      <span aria-hidden="true" className="text-line-strong">
                        ·
                      </span>
                      <span className="text-ink-subtle">{q.groupLabel}</span>
                    </div>
                    <p className="text-sm leading-relaxed text-ink break-words [overflow-wrap:anywhere]">
                      {q.question}
                    </p>
                  </div>
                </li>
              ))}
            </ol>

            {hasMore && (
              <div className="border-t border-line px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-ink-subtle tabular-nums">
                  Showing {visibleQuestions.length} of {questions.length}{' '}
                  questions
                </span>
                <button
                  type="button"
                  onClick={() => setShowAll((prev) => !prev)}
                  className="rounded-md px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent-soft transition-colors whitespace-nowrap shrink-0"
                >
                  {showAll
                    ? 'Show top 5'
                    : `Show all (${questions.length})`}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
