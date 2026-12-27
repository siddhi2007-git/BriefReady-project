import { AlertCircle, Loader2 } from 'lucide-react';
import {
  EXAMPLE_REQUEST,
  MAX_REQUEST_CHARS,
  MIN_REQUEST_CHARS,
} from '../../shared/types.ts';

interface InputScreenProps {
  text: string;
  onTextChange: (next: string) => void;
  onAnalyse: () => void;
  onClear: () => void;
  isLoading: boolean;
  error: string | null;
  validationMessage: string | null;
  canRetry: boolean;
}

export function InputScreen({
  text,
  onTextChange,
  onAnalyse,
  onClear,
  isLoading,
  error,
  validationMessage,
  canRetry,
}: InputScreenProps) {
  const charCount = text.length;
  const trimmedLength = text.trim().length;
  const isNearLimit = charCount >= MAX_REQUEST_CHARS - 250;

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <div className="mb-8">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink">
          Turn a vague client request into a clear draft brief
        </h1>
        <p className="mt-3 text-base leading-relaxed text-ink-muted max-w-2xl">
          Paste one project message from a client. BriefReady separates confirmed
          facts, unclear wording, and missing decisions so nothing is presented
          as a fact without a verified quote.
        </p>
      </div>

      <section
        aria-label="Client project request input"
        className="rounded-lg border border-line bg-surface p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-2">
          <label
            htmlFor="client-request-input"
            className="text-sm font-semibold text-ink"
          >
            Client project request
          </label>
          <span
            className={`font-mono text-xs tabular-nums ${
              isNearLimit ? 'text-missing font-medium' : 'text-ink-subtle'
            }`}
            aria-live="polite"
          >
            {charCount.toLocaleString()} / {MAX_REQUEST_CHARS.toLocaleString()}
          </span>
        </div>

        <textarea
          id="client-request-input"
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          maxLength={MAX_REQUEST_CHARS}
          disabled={isLoading}
          rows={8}
          placeholder="Paste the client's email, chat message, or project note here..."
          className="w-full resize-y rounded-md border border-line-strong bg-canvas px-4 py-3 text-sm sm:text-base leading-relaxed text-ink placeholder:text-ink-subtle focus:border-accent focus:bg-surface disabled:opacity-60"
          aria-describedby="input-privacy-note input-validation-msg"
        />

        {validationMessage && (
          <p
            id="input-validation-msg"
            role="alert"
            className="mt-3 flex min-w-0 items-start gap-2 text-sm text-missing break-words [overflow-wrap:anywhere]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="min-w-0">{validationMessage}</span>
          </p>
        )}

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
                onClick={onAnalyse}
                disabled={isLoading}
                className="self-start sm:self-auto rounded-md border border-red-300 bg-surface px-3 py-1.5 text-xs font-medium text-missing whitespace-nowrap shrink-0 hover:bg-red-50 transition-colors"
              >
                Retry
              </button>
            )}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onAnalyse}
            disabled={isLoading}
            className="inline-flex min-h-[42px] max-w-full items-center justify-center gap-2 rounded-md bg-accent px-5 py-2.5 text-sm font-medium text-white whitespace-nowrap shrink-0 hover:bg-accent-hover disabled:opacity-60 transition-colors"
          >
            {isLoading && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            <span>{isLoading ? 'Analysing request...' : 'Analyse request'}</span>
          </button>

          <button
            type="button"
            onClick={() => onTextChange(EXAMPLE_REQUEST)}
            disabled={isLoading}
            className="min-h-[42px] rounded-md border border-line-strong bg-surface px-4 py-2.5 text-sm font-medium text-ink whitespace-nowrap shrink-0 hover:bg-surface-muted disabled:opacity-60 transition-colors"
          >
            Try an example
          </button>

          <button
            type="button"
            onClick={onClear}
            disabled={isLoading || text.length === 0}
            className="min-h-[42px] rounded-md px-3.5 py-2.5 text-sm font-medium text-ink-muted whitespace-nowrap shrink-0 hover:bg-surface-muted hover:text-ink disabled:opacity-40 transition-colors"
          >
            Clear
          </button>
        </div>

        <p
          id="input-privacy-note"
          className="mt-5 border-t border-line pt-4 text-xs leading-relaxed text-ink-subtle"
        >
          Privacy note: Your text is sent to Google&apos;s Gemini API from our
          server for analysis. Do not paste sensitive, confidential, or private
          information. Email addresses and phone numbers are replaced with
          placeholders of the same length before leaving our server.
          {trimmedLength > 0 && trimmedLength < MIN_REQUEST_CHARS && (
            <span className="ml-1 text-ink-muted">
              Minimum {MIN_REQUEST_CHARS} characters required.
            </span>
          )}
        </p>
      </section>

      <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-3 text-sm">
        <div>
          <h2 className="font-display font-semibold text-ink">Confirmed</h2>
          <p className="mt-1 text-ink-muted leading-relaxed">
            Clear facts backed by an exact quote checked in code against the
            client text.
          </p>
        </div>
        <div>
          <h2 className="font-display font-semibold text-ink">Unclear</h2>
          <p className="mt-1 text-ink-muted leading-relaxed">
            Vague terms such as modern, fast, or simple, plus any conflicting
            statements, flagged with questions.
          </p>
        </div>
        <div>
          <h2 className="font-display font-semibold text-ink">Missing</h2>
          <p className="mt-1 text-ink-muted leading-relaxed">
            Important scope, timeline, content, budget, or sign-off decisions
            not yet mentioned.
          </p>
        </div>
      </div>
    </main>
  );
}
