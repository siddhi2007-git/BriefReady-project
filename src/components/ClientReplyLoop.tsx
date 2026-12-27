import { AlertCircle, Loader2 } from 'lucide-react';
import {
  CATEGORY_LABELS,
  MAX_REQUEST_CHARS,
  type ChangeEntry,
} from '../../shared/types.ts';

interface ClientReplyLoopProps {
  replyText: string;
  onReplyTextChange: (next: string) => void;
  onSubmitReply: () => void;
  isUpdating: boolean;
  error: string | null;
  canRetry: boolean;
  changes: ChangeEntry[];
  replyCount: number;
}

function changeLabel(kind: ChangeEntry['kind']): {
  text: string;
  className: string;
} {
  switch (kind) {
    case 'added_confirmed':
      return { text: 'Confirmed', className: 'text-confirmed' };
    case 'conflict':
      return { text: 'Conflict', className: 'text-unclear' };
    case 'added_unclear':
      return { text: 'Unclear', className: 'text-unclear' };
    case 'added_missing':
      return { text: 'Missing', className: 'text-missing' };
    case 'status_changed':
      return { text: 'Status changed', className: 'text-accent' };
    default:
      return { text: 'Updated', className: 'text-ink-muted' };
  }
}

export function ClientReplyLoop({
  replyText,
  onReplyTextChange,
  onSubmitReply,
  isUpdating,
  error,
  canRetry,
  changes,
  replyCount,
}: ClientReplyLoopProps) {
  const charCount = replyText.length;

  return (
    <section
      id="reply-section"
      className="scroll-mt-24 pt-12 border-t border-line"
    >
      <div className="mb-6">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">
          Update from client reply
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          Paste what the client replied. We analyse it alongside the original
          request and current points, verify quotes against their exact source,
          flag conflicts as Unclear, and keep any brief fields you edited.
        </p>
      </div>

      <div className="min-w-0 rounded-lg border border-line bg-surface p-4 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-2">
          <label
            htmlFor="client-reply-input"
            className="text-sm font-semibold text-ink"
          >
            Paste the client&apos;s reply
          </label>
          <span className="font-mono text-xs text-ink-subtle tabular-nums">
            {charCount.toLocaleString()} / {MAX_REQUEST_CHARS.toLocaleString()}
          </span>
        </div>

        <textarea
          id="client-reply-input"
          value={replyText}
          onChange={(e) => onReplyTextChange(e.target.value)}
          maxLength={MAX_REQUEST_CHARS}
          disabled={isUpdating}
          rows={5}
          placeholder="Paste the client's answers here (for example, pages needed, launch date, budget, or brand references)..."
          className="w-full resize-y rounded-md border border-line-strong bg-canvas px-4 py-3 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-accent focus:bg-surface disabled:opacity-60"
        />

        {error && (
          <div
            role="alert"
            className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-md border border-red-200 bg-missing-bg px-4 py-3 text-sm text-missing"
          >
            <div className="flex min-w-0 items-start gap-2 break-words [overflow-wrap:anywhere]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0">{error}</span>
            </div>
            {canRetry && (
              <button
                type="button"
                onClick={onSubmitReply}
                disabled={isUpdating}
                className="self-start sm:self-auto rounded-md border border-red-300 bg-surface px-3 py-1.5 text-xs font-medium text-missing whitespace-nowrap shrink-0 hover:bg-red-50 transition-colors"
              >
                Retry
              </button>
            )}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onSubmitReply}
            disabled={isUpdating || replyText.trim().length < 3}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-white whitespace-nowrap shrink-0 hover:bg-accent-hover disabled:opacity-50 transition-colors"
          >
            {isUpdating && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            <span>{isUpdating ? 'Updating brief...' : 'Update brief'}</span>
          </button>

          {replyCount > 0 && (
            <span className="text-xs text-ink-subtle tabular-nums">
              {replyCount} client {replyCount === 1 ? 'reply' : 'replies'} applied
            </span>
          )}
        </div>
      </div>

      {changes.length > 0 && (
        <div
          className="mt-6 rounded-lg border border-line bg-surface"
          aria-live="polite"
        >
          <div className="border-b border-line px-5 py-3.5">
            <h3 className="font-display text-sm font-semibold text-ink">
              What changed
            </h3>
          </div>
          <ul className="divide-y divide-line">
            {changes.map((entry, idx) => {
              const label = changeLabel(entry.kind);
              return (
                <li key={idx} className="px-4 sm:px-5 py-3.5 text-sm min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs mb-0.5">
                    <span className={`font-semibold ${label.className}`}>
                      {label.text}
                    </span>
                    <span aria-hidden="true" className="text-line-strong">
                      ·
                    </span>
                    <span className="text-ink-muted">
                      {CATEGORY_LABELS[entry.category]}
                    </span>
                  </div>
                  <p className="text-ink leading-relaxed break-words [overflow-wrap:anywhere]">{entry.summary}</p>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
