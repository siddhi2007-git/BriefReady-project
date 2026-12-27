import { useState } from 'react';
import {
  CATEGORIES,
  MAX_REQUEST_CHARS,
  MIN_REQUEST_CHARS,
  type AnalyseResponse,
  type ApiErrorResponse,
  type BriefCategory,
  type BriefPoint,
  type ChangeEntry,
  type ReplyUpdateResponse,
} from '../shared/types.ts';
import { buildConfirmedTextForCategory } from './lib/briefHelpers.ts';
import { Header } from './components/Header.tsx';
import { InputScreen } from './components/InputScreen.tsx';
import { ReviewSection } from './components/ReviewSection.tsx';
import { EditableBriefSection } from './components/EditableBriefSection.tsx';
import { ClientQuestionsSection } from './components/ClientQuestionsSection.tsx';
import { ClientReplyLoop } from './components/ClientReplyLoop.tsx';

function makeEmptyEditedFlags(): Record<BriefCategory, boolean> {
  return CATEGORIES.reduce(
    (acc, cat) => {
      acc[cat] = false;
      return acc;
    },
    {} as Record<BriefCategory, boolean>,
  );
}

function makeFieldValuesFromPoints(
  points: BriefPoint[],
): Record<BriefCategory, string> {
  return CATEGORIES.reduce(
    (acc, cat) => {
      acc[cat] = buildConfirmedTextForCategory(cat, points);
      return acc;
    },
    {} as Record<BriefCategory, string>,
  );
}

export default function App() {
  const [screen, setScreen] = useState<'input' | 'review'>('input');

  // Screen 1 state
  const [requestText, setRequestText] = useState('');
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const [isAnalysing, setIsAnalysing] = useState(false);
  const [analyseError, setAnalyseError] = useState<string | null>(null);
  const [canRetryAnalyse, setCanRetryAnalyse] = useState(false);

  // Screen 2 review state
  const [analysedOriginal, setAnalysedOriginal] = useState('');
  const [replies, setReplies] = useState<string[]>([]);
  const [points, setPoints] = useState<BriefPoint[]>([]);
  const [meta, setMeta] = useState<AnalyseResponse['meta'] | null>(null);

  // Editable brief state
  const [fieldValues, setFieldValues] = useState<Record<BriefCategory, string>>(
    () => makeFieldValuesFromPoints([]),
  );
  const [editedFlags, setEditedFlags] = useState<Record<BriefCategory, boolean>>(
    () => makeEmptyEditedFlags(),
  );
  const [checkedDeliverableIds, setCheckedDeliverableIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [updatedEditedCategories, setUpdatedEditedCategories] = useState<BriefCategory[]>([]);

  // Client reply loop state
  const [replyText, setReplyText] = useState('');
  const [isUpdatingReply, setIsUpdatingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [canRetryReply, setCanRetryReply] = useState(false);
  const [changes, setChanges] = useState<ChangeEntry[]>([]);

  const hasReview = analysedOriginal.length > 0 && points.length > 0;

  const handleRequestTextChange = (next: string) => {
    setRequestText(next.slice(0, MAX_REQUEST_CHARS));
    setValidationMessage(null);
    setAnalyseError(null);
  };

  const handleClear = () => {
    setRequestText('');
    setValidationMessage(null);
    setAnalyseError(null);
    setCanRetryAnalyse(false);
  };

  const handleAnalyse = async () => {
    const trimmed = requestText.trim();
    if (trimmed.length < MIN_REQUEST_CHARS) {
      setValidationMessage(
        `Please add a bit more detail — enter at least ${MIN_REQUEST_CHARS} characters before analysing.`,
      );
      return;
    }
    if (requestText.length > MAX_REQUEST_CHARS) {
      setValidationMessage(
        `Please keep the request within ${MAX_REQUEST_CHARS.toLocaleString()} characters.`,
      );
      return;
    }

    setValidationMessage(null);
    setAnalyseError(null);
    setCanRetryAnalyse(false);
    setIsAnalysing(true);

    try {
      const response = await fetch('/api/analyse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: requestText }),
      });

      const payload = (await response.json().catch(() => null)) as
        | AnalyseResponse
        | ApiErrorResponse
        | null;

      if (!response.ok || !payload || !('points' in payload)) {
        const message =
          payload && 'error' in payload
            ? payload.error
            : 'Unable to analyse this request right now. Please try again.';
        const retryable =
          payload && 'retryable' in payload ? Boolean(payload.retryable) : true;
        setAnalyseError(message);
        setCanRetryAnalyse(retryable);
        return;
      }

      setAnalysedOriginal(requestText);
      setReplies([]);
      setPoints(payload.points);
      setMeta(payload.meta);
      setFieldValues(makeFieldValuesFromPoints(payload.points));
      setEditedFlags(makeEmptyEditedFlags());
      setCheckedDeliverableIds(new Set());
      setUpdatedEditedCategories([]);
      setReplyText('');
      setReplyError(null);
      setCanRetryReply(false);
      setChanges([]);
      setScreen('review');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setAnalyseError(
        'Could not reach the server. Your text is still here — please try again.',
      );
      setCanRetryAnalyse(true);
    } finally {
      setIsAnalysing(false);
    }
  };

  const handleFieldChange = (category: BriefCategory, value: string) => {
    setFieldValues((prev) => ({ ...prev, [category]: value }));
    const confirmedDefault = buildConfirmedTextForCategory(category, points);
    setEditedFlags((prev) => ({
      ...prev,
      [category]: value !== confirmedDefault,
    }));
  };

  const handleResetField = (category: BriefCategory) => {
    const confirmedDefault = buildConfirmedTextForCategory(category, points);
    setFieldValues((prev) => ({ ...prev, [category]: confirmedDefault }));
    setEditedFlags((prev) => ({ ...prev, [category]: false }));
    setUpdatedEditedCategories((prev) => prev.filter((c) => c !== category));
  };

  const handleToggleDeliverable = (id: string) => {
    setCheckedDeliverableIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSubmitReply = async () => {
    const trimmed = replyText.trim();
    if (trimmed.length < 3) {
      setReplyError("Please paste the client's reply before updating the brief.");
      setCanRetryReply(false);
      return;
    }

    setReplyError(null);
    setCanRetryReply(false);
    setIsUpdatingReply(true);

    const nextReplies = [...replies, replyText];

    try {
      const response = await fetch('/api/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalRequest: analysedOriginal,
          replies: nextReplies,
          currentPoints: points,
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | ReplyUpdateResponse
        | ApiErrorResponse
        | null;

      if (!response.ok || !payload || !('points' in payload)) {
        const message =
          payload && 'error' in payload
            ? payload.error
            : 'Unable to process the client reply right now. Please try again.';
        const retryable =
          payload && 'retryable' in payload ? Boolean(payload.retryable) : true;
        setReplyError(message);
        setCanRetryReply(retryable);
        return;
      }

      const previousPoints = points;
      const newPoints = payload.points;

      // Update brief fields while preserving any category marked "Edited by you"
      const nextFieldValues = { ...fieldValues };
      const touchedEdited: BriefCategory[] = [];
      for (const cat of CATEGORIES) {
        const prevConfirmed = buildConfirmedTextForCategory(cat, previousPoints);
        const nextConfirmed = buildConfirmedTextForCategory(cat, newPoints);
        if (editedFlags[cat]) {
          if (prevConfirmed !== nextConfirmed) {
            touchedEdited.push(cat);
          }
        } else {
          nextFieldValues[cat] = nextConfirmed;
        }
      }

      setReplies(nextReplies);
      setPoints(newPoints);
      setMeta(payload.meta);
      setFieldValues(nextFieldValues);
      setUpdatedEditedCategories((prev) =>
        Array.from(new Set([...prev, ...touchedEdited])),
      );
      setChanges(payload.changes);
      setReplyText('');
    } catch {
      setReplyError(
        'Could not reach the server. Your pasted reply is still here — please try again.',
      );
      setCanRetryReply(true);
    } finally {
      setIsUpdatingReply(false);
    }
  };

  const handleGoToReviewSection = (sectionId: string) => {
    if (screen !== 'review') {
      setScreen('review');
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return;
    }
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-canvas text-ink flex flex-col">
      <Header
        screen={screen}
        hasReview={hasReview}
        onGoToInput={() => setScreen('input')}
        onGoToReviewSection={handleGoToReviewSection}
      />

      <div className="flex-1 min-w-0">
        {screen === 'input' ? (
          <InputScreen
            text={requestText}
            onTextChange={handleRequestTextChange}
            onAnalyse={handleAnalyse}
            onClear={handleClear}
            isLoading={isAnalysing}
            error={analyseError}
            validationMessage={validationMessage}
            canRetry={canRetryAnalyse}
          />
        ) : (
          <main className="mx-auto w-full min-w-0 max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8 space-y-12">
            <ReviewSection
              originalRequest={analysedOriginal}
              replies={replies}
              points={points}
              meta={meta}
            />

            <EditableBriefSection
              points={points}
              fieldValues={fieldValues}
              editedFlags={editedFlags}
              checkedDeliverableIds={checkedDeliverableIds}
              updatedEditedCategories={updatedEditedCategories}
              onFieldChange={handleFieldChange}
              onResetField={handleResetField}
              onToggleDeliverable={handleToggleDeliverable}
            />

            <ClientQuestionsSection points={points} />

            <ClientReplyLoop
              replyText={replyText}
              onReplyTextChange={(next) => {
                setReplyText(next.slice(0, MAX_REQUEST_CHARS));
                setReplyError(null);
              }}
              onSubmitReply={handleSubmitReply}
              isUpdating={isUpdatingReply}
              error={replyError}
              canRetry={canRetryReply}
              changes={changes}
              replyCount={replies.length}
            />
          </main>
        )}
      </div>

      <footer className="mt-16 border-t border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-start sm:items-center justify-between gap-2 px-4 py-5 text-xs text-ink-subtle sm:px-6 lg:px-8">
          <span>BriefReady — Structured project briefs from client messages.</span>
          <span>Text is processed in memory and not stored in any database.</span>
        </div>
      </footer>
    </div>
  );
}
