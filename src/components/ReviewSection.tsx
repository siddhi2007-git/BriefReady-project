import { useEffect, useRef, useState } from 'react';
import {
  CATEGORY_LABELS,
  type BriefPoint,
  type PointStatus,
} from '../../shared/types.ts';
import { splitTextByRange } from '../lib/briefHelpers.ts';

interface ReviewSectionProps {
  originalRequest: string;
  replies: string[];
  points: BriefPoint[];
  meta: {
    redactedCount: number;
    quoteDowngrades: number;
    vagueDowngrades: number;
    checklistAdditions: number;
  } | null;
}

type FilterValue = 'All' | PointStatus;

function statusTextClass(status: PointStatus): string {
  if (status === 'Confirmed') return 'text-confirmed';
  if (status === 'Unclear') return 'text-unclear';
  return 'text-missing';
}

function statusHighlightClass(status: PointStatus): string {
  return status === 'Confirmed' ? 'highlight-confirmed' : 'highlight-unclear';
}

function reasonNote(point: BriefPoint): string | null {
  switch (point.downgradedReason) {
    case 'vague_word':
      return point.flaggedVagueWords && point.flaggedVagueWords.length > 0
        ? `Marked Unclear because it relies on vague wording (${point.flaggedVagueWords.join(', ')}).`
        : 'Marked Unclear because it relies on vague wording.';
    case 'quote_not_found':
      return 'Original quote could not be verified in the text; removed and moved to Missing.';
    case 'conflict':
      return 'Conflicts with an earlier statement; marked Unclear for confirmation.';
    case 'checklist_rule':
      return 'Added by completeness checklist.';
    default:
      return null;
  }
}

export function ReviewSection({
  originalRequest,
  replies,
  points,
  meta,
}: ReviewSectionProps) {
  const [filter, setFilter] = useState<FilterValue>('All');
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const highlightRef = useRef<HTMLElement | null>(null);
  const sourcePanelRef = useRef<HTMLDivElement | null>(null);

  const selectedPoint = points.find((p) => p.id === selectedPointId) ?? null;

  const counts = {
    All: points.length,
    Confirmed: points.filter((p) => p.status === 'Confirmed').length,
    Unclear: points.filter((p) => p.status === 'Unclear').length,
    Missing: points.filter((p) => p.status === 'Missing').length,
  };

  const filteredPoints =
    filter === 'All' ? points : points.filter((p) => p.status === filter);

  useEffect(() => {
    if (selectedPoint && selectedPoint.matchRange && highlightRef.current) {
      highlightRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [selectedPoint]);

  const handleSelectPoint = (pt: BriefPoint) => {
    const nextId = selectedPointId === pt.id ? null : pt.id;
    setSelectedPointId(nextId);

    // On mobile stacked layout, smoothly scroll to the highlighted source text
    if (
      nextId &&
      pt.matchRange &&
      typeof window !== 'undefined' &&
      window.innerWidth < 1024 &&
      sourcePanelRef.current
    ) {
      sourcePanelRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  };

  const renderTextWithHighlight = (
    text: string,
    isTargetSource: boolean,
    point: BriefPoint | null,
  ) => {
    if (!isTargetSource || !point || !point.matchRange) {
      return <>{text}</>;
    }
    const split = splitTextByRange(text, point.matchRange);
    if (!split) {
      return <>{text}</>;
    }
    return (
      <>
        {split.before}
        <mark
          ref={highlightRef}
          className={statusHighlightClass(point.status)}
        >
          {split.match}
        </mark>
        {split.after}
      </>
    );
  };

  const filterTabs: FilterValue[] = ['All', 'Confirmed', 'Unclear', 'Missing'];

  return (
    <section id="review-section" className="min-w-0 scroll-mt-24">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between min-w-0">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
            Request review
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-ink-muted tabular-nums">
            <span className="font-medium text-confirmed">
              {counts.Confirmed} Confirmed
            </span>
            <span aria-hidden="true" className="text-line-strong">
              ·
            </span>
            <span className="font-medium text-unclear">
              {counts.Unclear} Unclear
            </span>
            <span aria-hidden="true" className="text-line-strong">
              ·
            </span>
            <span className="font-medium text-missing">
              {counts.Missing} Missing
            </span>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Filter points by status"
          className="flex flex-wrap sm:inline-flex w-full sm:w-auto self-start items-center gap-1 rounded-lg bg-surface-muted p-1"
        >
          {filterTabs.map((tab) => {
            const active = filter === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab)}
                className={`rounded-md px-2.5 sm:px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 tabular-nums transition-colors ${
                  active
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {tab} ({counts[tab]})
              </button>
            );
          })}
        </div>
      </div>

      {meta && (meta.redactedCount > 0 || meta.vagueDowngrades > 0 || meta.quoteDowngrades > 0 || meta.checklistAdditions > 0) && (
        <p className="mb-6 text-xs leading-relaxed text-ink-subtle tabular-nums break-words [overflow-wrap:anywhere]">
          Automated checks applied:
          {meta.redactedCount > 0 && ` ${meta.redactedCount} contact detail${meta.redactedCount === 1 ? '' : 's'} masked before analysis ·`}
          {meta.vagueDowngrades > 0 && ` ${meta.vagueDowngrades} vague term${meta.vagueDowngrades === 1 ? '' : 's'} moved to Unclear ·`}
          {meta.quoteDowngrades > 0 && ` ${meta.quoteDowngrades} unverified quote${meta.quoteDowngrades === 1 ? '' : 's'} moved to Missing ·`}
          {meta.checklistAdditions > 0 && ` ${meta.checklistAdditions} missing checklist item${meta.checklistAdditions === 1 ? '' : 's'} added`}
          {meta.checklistAdditions === 0 && ' All checks complete'}
        </p>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start min-w-0">
        {/* Left Column: Original request (unchanged) + any client replies */}
        <div
          ref={sourcePanelRef}
          className="min-w-0 lg:col-span-5 lg:sticky lg:top-20 space-y-4 scroll-mt-24"
        >
          <div className="min-w-0 rounded-lg border border-line bg-surface p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
              <h2 className="font-display text-sm font-semibold text-ink">
                Original request
              </h2>
              <span className="text-xs text-ink-subtle">Unchanged</span>
            </div>
            <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-ink">
              {renderTextWithHighlight(
                originalRequest,
                selectedPoint?.matchRange?.source === 'original',
                selectedPoint,
              )}
            </p>
          </div>

          {replies.map((replyText, idx) => {
            const isTarget =
              selectedPoint?.matchRange?.source === 'reply' &&
              (selectedPoint.matchRange.replyIndex === idx ||
                (selectedPoint.matchRange.replyIndex === undefined &&
                  idx === replies.length - 1));
            return (
              <div
                key={idx}
                className="min-w-0 rounded-lg border border-line bg-surface p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                  <h2 className="font-display text-sm font-semibold text-ink">
                    Client reply {replies.length > 1 ? idx + 1 : ''}
                  </h2>
                  <span className="text-xs text-ink-subtle">Unchanged</span>
                </div>
                <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-sm leading-relaxed text-ink">
                  {renderTextWithHighlight(replyText, isTarget, selectedPoint)}
                </p>
              </div>
            );
          })}

          <p className="text-xs text-ink-subtle">
            Select any Confirmed or Unclear point to highlight its exact quote
            in the text above.
          </p>
        </div>

        {/* Right Column: Points list */}
        <div className="min-w-0 lg:col-span-7 rounded-lg border border-line bg-surface">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line px-4 sm:px-5 py-3.5">
            <h2 className="font-display text-sm font-semibold text-ink">
              Extracted points
            </h2>
            <span className="text-xs text-ink-subtle tabular-nums">
              Showing {filteredPoints.length} of {points.length}
            </span>
          </div>

          {filteredPoints.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-ink-muted">
              No points match the {filter} filter.
            </div>
          ) : (
            <ul className="divide-y divide-line" aria-label="Extracted brief points">
              {filteredPoints.map((pt) => {
                const isSelected = selectedPointId === pt.id;
                const note = reasonNote(pt);
                const hasQuote = pt.quote.length > 0 && pt.status !== 'Missing';
                const sourceLabel =
                  pt.source === 'reply'
                    ? 'Client reply'
                    : pt.source === 'original'
                      ? 'Original request'
                      : null;

                return (
                  <li key={pt.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectPoint(pt)}
                      aria-pressed={isSelected}
                      className={`w-full min-w-0 px-4 sm:px-5 py-4 text-left transition-colors focus-visible:outline-offset-[-2px] ${
                        isSelected
                          ? 'bg-accent-soft'
                          : 'bg-surface hover:bg-canvas'
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                        <span className={`font-semibold ${statusTextClass(pt.status)}`}>
                          {pt.status}
                        </span>
                        <span aria-hidden="true" className="text-line-strong">
                          ·
                        </span>
                        <span className="font-medium text-ink-muted">
                          {CATEGORY_LABELS[pt.category]}
                        </span>
                        {replies.length > 0 && sourceLabel && (
                          <>
                            <span aria-hidden="true" className="text-line-strong">
                              ·
                            </span>
                            <span className="text-ink-subtle">
                              From: {sourceLabel}
                            </span>
                          </>
                        )}
                      </div>

                      <p className="mt-1.5 text-sm font-medium leading-snug text-ink break-words [overflow-wrap:anywhere]">
                        {pt.statement}
                      </p>

                      {hasQuote ? (
                        <blockquote className="mt-2 rounded bg-surface-muted px-3 py-1.5 text-xs leading-relaxed text-ink-muted break-words [overflow-wrap:anywhere]">
                          &ldquo;{pt.quote}&rdquo;
                        </blockquote>
                      ) : (
                        <p className="mt-1.5 text-xs text-ink-subtle">
                          No quote (not stated in client text)
                        </p>
                      )}

                      {pt.question && (
                        <p className="mt-2 text-xs leading-relaxed text-ink-muted break-words [overflow-wrap:anywhere]">
                          <span className="font-medium text-ink">Question:</span>{' '}
                          {pt.question}
                        </p>
                      )}

                      {note && (
                        <p className="mt-1.5 text-xs text-ink-subtle break-words [overflow-wrap:anywhere]">{note}</p>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
