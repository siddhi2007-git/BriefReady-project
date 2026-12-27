interface HeaderProps {
  screen: 'input' | 'review';
  hasReview: boolean;
  onGoToInput: () => void;
  onGoToReviewSection: (sectionId: string) => void;
}

export function Header({
  screen,
  hasReview,
  onGoToInput,
  onGoToReviewSection,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 md:gap-8 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onGoToInput}
          className="font-display text-lg font-bold tracking-tight text-ink whitespace-nowrap shrink-0 hover:text-accent transition-colors"
        >
          BriefReady
        </button>

        {hasReview && screen === 'review' ? (
          <nav
            aria-label="Brief sections"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-ink-muted"
          >
            <button
              type="button"
              onClick={() => onGoToReviewSection('review-section')}
              className="whitespace-nowrap shrink-0 hover:text-ink transition-colors"
            >
              Review
            </button>
            <button
              type="button"
              onClick={() => onGoToReviewSection('brief-section')}
              className="whitespace-nowrap shrink-0 hover:text-ink transition-colors"
            >
              Editable brief
            </button>
            <button
              type="button"
              onClick={() => onGoToReviewSection('questions-section')}
              className="whitespace-nowrap shrink-0 hover:text-ink transition-colors"
            >
              Questions
            </button>
            <button
              type="button"
              onClick={() => onGoToReviewSection('reply-section')}
              className="whitespace-nowrap shrink-0 hover:text-ink transition-colors"
            >
              Client reply
            </button>
          </nav>
        ) : (
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-ink-muted"
          >
            <span className="whitespace-nowrap shrink-0 text-ink-subtle">
              Confirmed, unclear, and missing facts
            </span>
          </nav>
        )}

        <div className="flex items-center shrink-0">
          {screen === 'review' ? (
            <button
              type="button"
              onClick={onGoToInput}
              className="rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0 hover:bg-accent-hover transition-colors"
            >
              Edit request
            </button>
          ) : hasReview ? (
            <button
              type="button"
              onClick={() => onGoToReviewSection('review-section')}
              className="rounded-md bg-accent px-3.5 py-2 text-xs font-medium text-white whitespace-nowrap shrink-0 hover:bg-accent-hover transition-colors"
            >
              Back to review
            </button>
          ) : (
            <span className="text-xs font-medium text-ink-subtle whitespace-nowrap shrink-0">
              No login required
            </span>
          )}
        </div>
      </div>

      {hasReview && screen === 'review' && (
        <nav
          aria-label="Brief sections mobile"
          className="flex md:hidden flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-line px-4 py-2 text-xs font-medium text-ink-muted"
        >
          <button
            type="button"
            onClick={() => onGoToReviewSection('review-section')}
            className="whitespace-nowrap shrink-0 py-1 hover:text-ink"
          >
            Review
          </button>
          <button
            type="button"
            onClick={() => onGoToReviewSection('brief-section')}
            className="whitespace-nowrap shrink-0 py-1 hover:text-ink"
          >
            Brief
          </button>
          <button
            type="button"
            onClick={() => onGoToReviewSection('questions-section')}
            className="whitespace-nowrap shrink-0 py-1 hover:text-ink"
          >
            Questions
          </button>
          <button
            type="button"
            onClick={() => onGoToReviewSection('reply-section')}
            className="whitespace-nowrap shrink-0 py-1 hover:text-ink"
          >
            Reply
          </button>
        </nav>
      )}
    </header>
  );
}
