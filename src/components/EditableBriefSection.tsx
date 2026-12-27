import { useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';
import {
  CATEGORIES,
  CATEGORY_LABELS,
  type BriefCategory,
  type BriefPoint,
} from '../../shared/types.ts';
import {
  buildConfirmedTextForCategory,
  copyTextToClipboard,
  formatPlainTextBrief,
  getConfirmedDeliverables,
} from '../lib/briefHelpers.ts';

interface EditableBriefSectionProps {
  points: BriefPoint[];
  fieldValues: Record<BriefCategory, string>;
  editedFlags: Record<BriefCategory, boolean>;
  checkedDeliverableIds: Set<string>;
  updatedEditedCategories: BriefCategory[];
  onFieldChange: (category: BriefCategory, value: string) => void;
  onResetField: (category: BriefCategory) => void;
  onToggleDeliverable: (id: string) => void;
}

export function EditableBriefSection({
  points,
  fieldValues,
  editedFlags,
  checkedDeliverableIds,
  updatedEditedCategories,
  onFieldChange,
  onResetField,
  onToggleDeliverable,
}: EditableBriefSectionProps) {
  const [copiedState, setCopiedState] = useState<'idle' | 'copied' | 'error'>('idle');
  const confirmedDeliverables = getConfirmedDeliverables(points);

  const handleCopyBrief = async () => {
    const text = formatPlainTextBrief(
      fieldValues,
      editedFlags,
      confirmedDeliverables,
      checkedDeliverableIds,
    );
    const ok = await copyTextToClipboard(text);
    setCopiedState(ok ? 'copied' : 'error');
    window.setTimeout(() => setCopiedState('idle'), 2400);
  };

  return (
    <section id="brief-section" className="scroll-mt-24 pt-12 border-t border-line">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">
            Editable draft brief
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Built only from Confirmed points. Unresolved fields display
            &ldquo;To be confirmed&rdquo;. Edit any field directly.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyBrief}
          className="inline-flex min-h-[40px] self-start sm:self-auto items-center gap-2 rounded-md border border-line-strong bg-surface px-4 py-2 text-xs font-medium text-ink whitespace-nowrap shrink-0 hover:bg-surface-muted transition-colors"
        >
          {copiedState === 'copied' ? (
            <>
              <Check className="h-3.5 w-3.5 text-confirmed" aria-hidden="true" />
              <span>Brief copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {copiedState === 'error' ? 'Copy failed' : 'Copy brief'}
              </span>
            </>
          )}
        </button>
      </div>

      {/* Deliverables checklist from Confirmed deliverables only */}
      <div className="mb-6 min-w-0 rounded-lg border border-line bg-surface p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 sm:gap-2 mb-3">
          <h3 className="font-display text-sm font-semibold text-ink">
            Deliverables checklist
          </h3>
          <span className="text-xs text-ink-subtle tabular-nums">
            Confirmed items only ({confirmedDeliverables.length})
          </span>
        </div>

        {confirmedDeliverables.length === 0 ? (
          <p className="text-sm text-ink-subtle">
            To be confirmed — no specific deliverables have been confirmed yet.
          </p>
        ) : (
          <ul className="space-y-2.5" aria-label="Confirmed deliverables checklist">
            {confirmedDeliverables.map((item) => {
              const checked = checkedDeliverableIds.has(item.id);
              return (
                <li key={item.id} className="flex items-start gap-3">
                  <input
                    id={`deliverable-${item.id}`}
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleDeliverable(item.id)}
                    className="mt-1 h-4 w-4 shrink-0 rounded border-line-strong accent-accent cursor-pointer"
                  />
                  <label
                    htmlFor={`deliverable-${item.id}`}
                    className={`min-w-0 flex-1 break-words [overflow-wrap:anywhere] text-sm leading-relaxed cursor-pointer ${
                      checked ? 'line-through text-ink-subtle' : 'text-ink'
                    }`}
                  >
                    {item.statement}
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Editable category sections */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {CATEGORIES.map((category) => {
          const isEdited = editedFlags[category];
          const confirmedText = buildConfirmedTextForCategory(category, points);
          const value = fieldValues[category] ?? '';
          const isUnresolved = value.trim().length === 0;
          const hasNewUpdateBehindEdit =
            isEdited && updatedEditedCategories.includes(category);

          return (
            <div
              key={category}
              className="min-w-0 rounded-lg border border-line bg-surface p-4 sm:p-5 flex flex-col"
            >
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mb-2">
                <label
                  htmlFor={`brief-field-${category}`}
                  className="font-display text-sm font-semibold text-ink"
                >
                  {CATEGORY_LABELS[category]}
                </label>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                  {isEdited ? (
                    <>
                      <span className="font-medium text-accent">
                        Edited by you
                      </span>
                      <button
                        type="button"
                        onClick={() => onResetField(category)}
                        className="inline-flex items-center gap-1 text-ink-subtle hover:text-ink transition-colors"
                        title="Revert to confirmed points"
                      >
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                        <span>Reset</span>
                      </button>
                    </>
                  ) : isUnresolved ? (
                    <span className="text-ink-subtle">To be confirmed</span>
                  ) : (
                    <span className="text-confirmed">Confirmed</span>
                  )}
                </div>
              </div>

              <textarea
                id={`brief-field-${category}`}
                value={value}
                onChange={(e) => onFieldChange(category, e.target.value)}
                rows={Math.max(2, Math.min(5, value.split('\n').length + 1))}
                placeholder="To be confirmed"
                className="w-full flex-1 resize-y rounded-md border border-line bg-canvas px-3 py-2 text-sm leading-relaxed text-ink placeholder:text-ink-subtle focus:border-accent focus:bg-surface"
              />

              {hasNewUpdateBehindEdit && confirmedText && (
                <p className="mt-2 text-xs text-ink-subtle leading-relaxed">
                  Your manual edit was kept. Click Reset to load the latest
                  confirmed points from the client reply.
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
