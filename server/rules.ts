import {
  CATEGORIES,
  PRIORITIES,
  REQUIRED_CHECKLIST_CATEGORIES,
  STATUSES,
  type BriefCategory,
  type BriefPoint,
  type ChangeEntry,
  type PointPriority,
  type PointStatus,
  type QuoteMatchRange,
} from '../shared/types.ts';

export interface Replacement {
  start: number;
  end: number;
  original: string;
  placeholder: string;
}

export interface RedactionResult {
  redacted: string;
  replacements: Replacement[];
  count: number;
}

function makeSameLengthPlaceholder(label: string, length: number): string {
  if (length <= 0) return '';
  if (length === 1) return '*';
  if (length === 2) return '[]';
  const innerPrefix = `${label}_`;
  const innerLength = length - 2;
  if (innerLength <= innerPrefix.length) {
    return `[${label.slice(0, innerLength).padEnd(innerLength, 'X')}]`;
  }
  return `[${innerPrefix}${'X'.repeat(innerLength - innerPrefix.length)}]`;
}

// Replace emails and phone numbers with placeholders of the exact same length.
export function redactPII(input: string): RedactionResult {
  const emailRegex = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
  // Matches typical phone formats while avoiding years (2026), currency ($5,000), or simple numbers.
  const phoneRegex =
    /(?<!\d)(?:(?:\+|00)\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?\d{3,4}[\s.-]?\d{3,4}|\d{3}[\s.-]\d{3}[\s.-]\d{4}|\d{3}[\s.-]\d{4}[\s.-]\d{3,4}|[6-9]\d{4}[\s.-]?\d{5}|\d{4,5}[\s.-]\d{6}|\+\d{1,3}[\s.-]?\d{6,12}|0\d{9,10})(?!\d)/g;

  const ranges: Array<{ start: number; end: number; label: string }> = [];

  for (const match of input.matchAll(emailRegex)) {
    if (match.index !== undefined) {
      ranges.push({
        start: match.index,
        end: match.index + match[0].length,
        label: 'EMAIL',
      });
    }
  }

  for (const match of input.matchAll(phoneRegex)) {
    if (match.index === undefined) continue;
    const raw = match[0];
    const digitCount = raw.replace(/\D/g, '').length;
    if (digitCount < 7 || digitCount > 15) continue;

    // Avoid dates like 2026-12-26
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) continue;

    // Avoid overlapping an already matched email range
    const start = match.index;
    const end = start + raw.length;
    const overlaps = ranges.some((r) => start < r.end && end > r.start);
    if (!overlaps) {
      ranges.push({ start, end, label: 'PHONE' });
    }
  }

  ranges.sort((a, b) => a.start - b.start);

  const replacements: Replacement[] = [];
  let cursor = 0;
  let redacted = '';

  for (const range of ranges) {
    if (range.start < cursor) continue;
    const original = input.slice(range.start, range.end);
    const placeholder = makeSameLengthPlaceholder(range.label, original.length);
    redacted += input.slice(cursor, range.start) + placeholder;
    replacements.push({
      start: range.start,
      end: range.end,
      original,
      placeholder,
    });
    cursor = range.end;
  }

  redacted += input.slice(cursor);

  return {
    redacted,
    replacements,
    count: replacements.length,
  };
}

function normalizeChar(ch: string): string {
  if (ch === '\u2018' || ch === '\u2019' || ch === '\u201A' || ch === '\u2032') {
    return "'";
  }
  if (ch === '\u201C' || ch === '\u201D' || ch === '\u201E' || ch === '\u2033') {
    return '"';
  }
  if (/\s/.test(ch)) {
    return ' ';
  }
  return ch.toLowerCase();
}

interface NormalizedMap {
  normalized: string;
  origStart: number[];
  origEnd: number[];
}

function buildNormalizedMap(text: string): NormalizedMap {
  let normalized = '';
  const origStart: number[] = [];
  const origEnd: number[] = [];
  let lastWasSpace = true;

  for (let i = 0; i < text.length; i++) {
    const ch = normalizeChar(text[i]);
    if (ch === ' ') {
      if (!lastWasSpace) {
        normalized += ' ';
        origStart.push(i);
        origEnd.push(i + 1);
        lastWasSpace = true;
      } else if (origEnd.length > 0) {
        origEnd[origEnd.length - 1] = i + 1;
      }
    } else {
      normalized += ch;
      origStart.push(i);
      origEnd.push(i + 1);
      lastWasSpace = false;
    }
  }

  // Trim trailing space
  if (normalized.endsWith(' ')) {
    normalized = normalized.slice(0, -1);
    origStart.pop();
    origEnd.pop();
  }

  return { normalized, origStart, origEnd };
}

function normalizeForSearch(quote: string): string {
  let out = '';
  let lastWasSpace = true;
  for (let i = 0; i < quote.length; i++) {
    const ch = normalizeChar(quote[i]);
    if (ch === ' ') {
      if (!lastWasSpace) {
        out += ' ';
        lastWasSpace = true;
      }
    } else {
      out += ch;
      lastWasSpace = false;
    }
  }
  return out.trim();
}

/**
 * Searches for quote inside source text, ignoring ONLY:
 * - letter case
 * - extra whitespace (multiple spaces, newlines, tabs)
 * - curly versus straight quotes
 *
 * Returns exact original [start, end) character offsets when found, or null.
 */
export function findQuoteRange(
  sourceText: string,
  quote: string,
): { start: number; end: number; matchedText: string } | null {
  const cleanQuote = normalizeForSearch(quote);
  if (!cleanQuote || cleanQuote.length < 2) {
    return null;
  }

  const map = buildNormalizedMap(sourceText);
  const idx = map.normalized.indexOf(cleanQuote);
  if (idx === -1) {
    return null;
  }

  const endIdx = idx + cleanQuote.length - 1;
  const start = map.origStart[idx];
  const end = map.origEnd[endIdx];
  if (start === undefined || end === undefined || end <= start) {
    return null;
  }

  return {
    start,
    end,
    matchedText: sourceText.slice(start, end),
  };
}

export const VAGUE_TERMS: readonly string[] = [
  'modern',
  'simple',
  'clean',
  'nice',
  'professional',
  'quickly',
  'fast',
  'soon',
  'asap',
  'user-friendly',
  'user friendly',
  'attractive',
  'good',
  'great',
  'sleek',
  'minimal',
  'minimalist',
  'fresh',
  'cool',
  'awesome',
  'amazing',
  'best',
  'better',
  'easy',
  'intuitive',
  'seamless',
  'robust',
  'scalable',
  'flexible',
  'affordable',
  'cheap',
  'reasonable',
  'standard',
  'basic',
  'polished',
  'stunning',
  'beautiful',
  'pretty',
  'urgent',
  'urgently',
  'quick',
  'shortly',
  'promptly',
  'eventually',
  'maybe',
  'possibly',
  'probably',
  'roughly',
  'approximately',
  'around',
  'high-quality',
  'high quality',
  'top-notch',
  'cutting-edge',
  'cutting edge',
  'next-gen',
  'engaging',
  'dynamic',
  'vibrant',
  'stylish',
  'elegant',
  'eye-catching',
  'eye catching',
];

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const VAGUE_REGEX_LIST = VAGUE_TERMS.map((term) => ({
  term,
  regex: new RegExp(`(?<![A-Za-z0-9])${escapeRegex(term)}(?![A-Za-z0-9])`, 'i'),
}));

export function detectVagueWords(text: string): string[] {
  const found: string[] = [];
  for (const entry of VAGUE_REGEX_LIST) {
    if (entry.regex.test(text)) {
      found.push(entry.term);
    }
  }
  return Array.from(new Set(found));
}

export function defaultQuestionForCategory(category: BriefCategory): string {
  switch (category) {
    case 'deliverables':
      return 'Which exact deliverables should be handed over at the end of the project?';
    case 'features':
      return 'Which features or interactive tools do you need included?';
    case 'pages':
      return 'Which specific pages or screens should the project include?';
    case 'content':
      return 'Who will provide the written copy, photos, and other assets, and when will they be ready?';
    case 'design':
      return 'Do you have brand colours, fonts, logo files, or example sites you like for the design direction?';
    case 'deadline':
      return 'What target launch date or deadline are you working towards?';
    case 'budget':
      return 'What budget range have you set aside for this project?';
    case 'responsibilities':
      return 'Who will review drafts, provide feedback, and handle hosting or domain setup?';
    case 'constraints':
      return 'Are there any technical, legal, accessibility, or platform limits we need to follow?';
    case 'definition of done':
      return 'What needs to be true for you to consider the project complete and ready for sign-off?';
  }
}

export function buildVagueQuestion(category: BriefCategory, vagueWords: string[]): string {
  const wordList = vagueWords.slice(0, 3).map((w) => `"${w}"`).join(', ');
  if (category === 'deadline') {
    return `You mentioned ${wordList} for timing. What specific calendar date or number of weeks do you need it launched by?`;
  }
  if (category === 'design') {
    return `What does ${wordList} mean for the look and feel? Could you share two or three reference examples or brand guidelines?`;
  }
  if (category === 'budget') {
    return `You used ${wordList} regarding cost. What specific budget range are you comfortable with?`;
  }
  if (category === 'features') {
    return `Could you clarify what ${wordList} means for this feature so we can confirm the exact behaviour needed?`;
  }
  return `You mentioned ${wordList}. Could you describe concretely what that means so we can agree on measurable requirements?`;
}

export interface RawGeminiPoint {
  id?: unknown;
  category?: unknown;
  statement?: unknown;
  status?: unknown;
  quote?: unknown;
  question?: unknown;
  priority?: unknown;
  source?: unknown;
  conflictsWith?: unknown;
}

export interface RawGeminiChange {
  kind?: unknown;
  category?: unknown;
  summary?: unknown;
}

const CATEGORY_SET = new Set<string>(CATEGORIES);
const STATUS_SET = new Set<string>(STATUSES);
const PRIORITY_SET = new Set<string>(PRIORITIES);

export function validateRawPointsPayload(
  payload: unknown,
): { valid: true; points: RawGeminiPoint[]; changes?: RawGeminiChange[] } | { valid: false; reason: string } {
  if (!payload || typeof payload !== 'object') {
    return { valid: false, reason: 'Response is not a JSON object.' };
  }

  const obj = payload as Record<string, unknown>;
  if (!Array.isArray(obj.points)) {
    return { valid: false, reason: 'Response is missing a points array.' };
  }

  for (let i = 0; i < obj.points.length; i++) {
    const item = obj.points[i];
    if (!item || typeof item !== 'object') {
      return { valid: false, reason: `Point at index ${i} is not an object.` };
    }
    const p = item as Record<string, unknown>;
    if (typeof p.category !== 'string' || !CATEGORY_SET.has(p.category)) {
      return { valid: false, reason: `Point at index ${i} has invalid category: ${String(p.category)}` };
    }
    if (typeof p.statement !== 'string' || p.statement.trim().length === 0) {
      return { valid: false, reason: `Point at index ${i} has an empty statement.` };
    }
    if (typeof p.status !== 'string' || !STATUS_SET.has(p.status)) {
      return { valid: false, reason: `Point at index ${i} has invalid status: ${String(p.status)}` };
    }
    if (typeof p.quote !== 'string') {
      return { valid: false, reason: `Point at index ${i} has non-string quote.` };
    }
    if (typeof p.question !== 'string') {
      return { valid: false, reason: `Point at index ${i} has non-string question.` };
    }
    if (typeof p.priority !== 'string' || !PRIORITY_SET.has(p.priority)) {
      return { valid: false, reason: `Point at index ${i} has invalid priority: ${String(p.priority)}` };
    }
  }

  const changes = Array.isArray(obj.changes) ? (obj.changes as RawGeminiChange[]) : undefined;
  return { valid: true, points: obj.points as RawGeminiPoint[], changes };
}

function makeSlugId(category: BriefCategory, index: number, existing: Set<string>): string {
  const prefix = category.replace(/\s+/g, '-');
  let n = index + 1;
  let candidate = `${prefix}-${n}`;
  while (existing.has(candidate)) {
    n++;
    candidate = `${prefix}-${n}`;
  }
  existing.add(candidate);
  return candidate;
}

export interface ProcessResult {
  points: BriefPoint[];
  quoteDowngrades: number;
  vagueDowngrades: number;
  checklistAdditions: number;
}

export interface SourceCorpus {
  originalText: string;
  originalRedacted: string;
  replyTexts: string[];
  replyRedactedTexts: string[];
}

function tryMatchQuoteInSource(
  text: string,
  redactedText: string,
  quote: string,
): { start: number; end: number; matchedText: string } | null {
  // Check against the redacted text first (where offsets match 1:1 with originalText),
  // then fallback to originalText in case Gemini already used unmodified text.
  const inRedacted = findQuoteRange(redactedText, quote);
  if (inRedacted) {
    return {
      start: inRedacted.start,
      end: inRedacted.end,
      matchedText: text.slice(inRedacted.start, inRedacted.end),
    };
  }
  return findQuoteRange(text, quote);
}

const EXCLUSION_QUOTE_REGEX =
  /\b(?:do\s+not\s+want|don't\s+want|does\s+not\s+want|doesn't\s+want|do\s+not\s+need|don't\s+need|does\s+not\s+need|doesn't\s+need|won't\s+need|no\s+need|not\s+required|not\s+needed|do\s+not\s+include|don't\s+include|should\s+not\s+include|shouldn't\s+include|exclude|excluding)\b/i;

function isExclusionQuote(quote: string): boolean {
  const normalized = normalizeForSearch(quote);
  return EXCLUSION_QUOTE_REGEX.test(normalized);
}

export function applyDeterministicRules(
  rawPoints: RawGeminiPoint[],
  corpus: SourceCorpus,
): ProcessResult {
  let quoteDowngrades = 0;
  let vagueDowngrades = 0;
  let checklistAdditions = 0;

  const usedIds = new Set<string>();
  const points: BriefPoint[] = [];

  for (let i = 0; i < rawPoints.length; i++) {
    const raw = rawPoints[i];
    let category = raw.category as BriefCategory;
    const statement = String(raw.statement).trim();
    let status = raw.status as PointStatus;
    let quote = String(raw.quote ?? '').trim();
    let question = String(raw.question ?? '').trim();
    const priority = raw.priority as PointPriority;
    const declaredSource = raw.source === 'reply' ? 'reply' : 'original';
    const isConflict = Boolean(raw.conflictsWith && String(raw.conflictsWith).trim().length > 0);

    const rawId = typeof raw.id === 'string' && raw.id.trim().length > 0 ? raw.id.trim() : '';
    let id = rawId && !usedIds.has(rawId) ? rawId : makeSlugId(category, i, usedIds);
    usedIds.add(id);

    let source: 'original' | 'reply' | 'none' = 'none';
    let matchRange: QuoteMatchRange | null = null;
    let downgradedReason: BriefPoint['downgradedReason'] = null;
    let flaggedVagueWords: string[] = [];

    if (status === 'Missing') {
      quote = '';
      source = 'none';
      if (!question) {
        question = defaultQuestionForCategory(category);
      }
    } else {
      // Confirmed or Unclear: QUOTE CHECK in code (not by AI).
      if (quote.length > 0) {
        const searchOrder: Array<'original' | 'reply'> =
          corpus.replyTexts.length === 0
            ? ['original']
            : declaredSource === 'reply'
              ? ['reply', 'original']
              : ['original', 'reply'];

        for (const candidateSource of searchOrder) {
          if (candidateSource === 'original') {
            const found = tryMatchQuoteInSource(
              corpus.originalText,
              corpus.originalRedacted,
              quote,
            );
            if (found) {
              quote = found.matchedText;
              source = 'original';
              matchRange = {
                start: found.start,
                end: found.end,
                source: 'original',
              };
              break;
            }
          } else {
            // Search latest reply first so newer quotes highlight the newest reply
            for (let rIdx = corpus.replyTexts.length - 1; rIdx >= 0; rIdx--) {
              const found = tryMatchQuoteInSource(
                corpus.replyTexts[rIdx],
                corpus.replyRedactedTexts[rIdx],
                quote,
              );
              if (found) {
                quote = found.matchedText;
                source = 'reply';
                matchRange = {
                  start: found.start,
                  end: found.end,
                  source: 'reply',
                  replyIndex: rIdx,
                };
                break;
              }
            }
            if (matchRange) break;
          }
        }
      }

      if (!matchRange) {
        // Quote not found in source text: remove quote and downgrade to Missing.
        quote = '';
        source = 'none';
        status = 'Missing';
        downgradedReason = 'quote_not_found';
        quoteDowngrades++;
        if (!question) {
          question = defaultQuestionForCategory(category);
        }
      }
    }

    // EXCLUSIONS RULE in code: anything the client does NOT want must be "constraints",
    // never "features" or "deliverables".
    if (
      (category === 'features' || category === 'deliverables') &&
      quote.length > 0 &&
      isExclusionQuote(quote)
    ) {
      category = 'constraints';
    }

    // Conflict enforcement: if Gemini flagged a conflict, force Unclear
    if (status === 'Confirmed' && isConflict) {
      status = 'Unclear';
      downgradedReason = 'conflict';
      if (!question) {
        question = `This conflicts with an earlier detail (${String(raw.conflictsWith).trim()}). Which version should we follow?`;
      }
    }

    // VAGUE WORD RULE in code: check both quote and statement.
    if (status === 'Confirmed' || status === 'Unclear') {
      const vagueInQuote = detectVagueWords(quote);
      const vagueInStatement = detectVagueWords(statement);
      const combinedVague = Array.from(new Set([...vagueInQuote, ...vagueInStatement]));

      if (combinedVague.length > 0) {
        flaggedVagueWords = combinedVague;
        if (status === 'Confirmed') {
          status = 'Unclear';
          downgradedReason = 'vague_word';
          vagueDowngrades++;
          question = buildVagueQuestion(category, combinedVague);
        } else if (!question) {
          question = buildVagueQuestion(category, combinedVague);
        }
      }
    }

    if (status === 'Unclear' && !question) {
      question = defaultQuestionForCategory(category);
    }
    if (status === 'Confirmed') {
      question = '';
    }

    points.push({
      id,
      category,
      statement,
      status,
      quote,
      question,
      priority,
      source,
      matchRange,
      flaggedVagueWords: flaggedVagueWords.length > 0 ? flaggedVagueWords : undefined,
      downgradedReason,
    });
  }

  // Deduplicate exact-duplicate statements within the same category and status
  const seenKey = new Set<string>();
  const dedupedPoints: BriefPoint[] = [];
  for (const pt of points) {
    const key = `${pt.category}|${pt.status}|${normalizeForSearch(pt.statement)}`;
    if (!seenKey.has(key)) {
      seenKey.add(key);
      dedupedPoints.push(pt);
    }
  }

  // CHECKLIST RULE in code:
  // If pages, features, content, deadline, budget, or definition of done has no point,
  // add a Missing point with a simple plain-language question.
  for (const reqCat of REQUIRED_CHECKLIST_CATEGORIES) {
    const hasPoint = dedupedPoints.some((p) => p.category === reqCat);
    if (!hasPoint) {
      checklistAdditions++;
      const id = makeSlugId(reqCat, dedupedPoints.length, usedIds);
      dedupedPoints.push({
        id,
        category: reqCat,
        statement: `No details provided yet for ${reqCat}.`,
        status: 'Missing',
        quote: '',
        question: defaultQuestionForCategory(reqCat),
        priority:
          reqCat === 'deadline' || reqCat === 'budget' || reqCat === 'definition of done'
            ? 'high'
            : 'medium',
        source: 'none',
        matchRange: null,
        downgradedReason: 'checklist_rule',
      });
    }
  }

  return {
    points: dedupedPoints,
    quoteDowngrades,
    vagueDowngrades,
    checklistAdditions,
  };
}

export function computeChanges(
  previousPoints: BriefPoint[],
  nextPoints: BriefPoint[],
  aiChanges?: RawGeminiChange[],
): ChangeEntry[] {
  const changes: ChangeEntry[] = [];
  const seenSummaries = new Set<string>();

  const pushUnique = (entry: ChangeEntry) => {
    const key = `${entry.kind}|${entry.category}|${normalizeForSearch(entry.summary)}`;
    if (!seenSummaries.has(key)) {
      seenSummaries.add(key);
      changes.push(entry);
    }
  };

  // Detect changes deterministically from previousPoints vs nextPoints
  for (const next of nextPoints) {
    const prevById = previousPoints.find((p) => p.id === next.id);
    const prevByStatement =
      prevById ??
      previousPoints.find(
        (p) =>
          p.category === next.category &&
          normalizeForSearch(p.statement) === normalizeForSearch(next.statement),
      );

    if (!prevByStatement) {
      if (next.downgradedReason === 'conflict') {
        pushUnique({
          kind: 'conflict',
          category: next.category,
          summary: `Conflict flagged: ${next.statement}`,
          newStatus: next.status,
        });
      } else if (next.status === 'Confirmed') {
        pushUnique({
          kind: 'added_confirmed',
          category: next.category,
          summary: `Confirmed: ${next.statement}`,
          newStatus: 'Confirmed',
        });
      } else if (next.status === 'Unclear') {
        pushUnique({
          kind: 'added_unclear',
          category: next.category,
          summary: `Needs clarification: ${next.statement}`,
          newStatus: 'Unclear',
        });
      } else if (next.downgradedReason !== 'checklist_rule') {
        pushUnique({
          kind: 'added_missing',
          category: next.category,
          summary: `Still missing: ${next.statement}`,
          newStatus: 'Missing',
        });
      }
      continue;
    }

    if (prevByStatement.status !== next.status) {
      pushUnique({
        kind: next.downgradedReason === 'conflict' ? 'conflict' : 'status_changed',
        category: next.category,
        summary: `${next.statement} (${prevByStatement.status} to ${next.status})`,
        previousStatus: prevByStatement.status,
        newStatus: next.status,
      });
    } else if (
      normalizeForSearch(prevByStatement.statement) !== normalizeForSearch(next.statement)
    ) {
      pushUnique({
        kind: 'updated',
        category: next.category,
        summary: `Updated: ${next.statement}`,
        previousStatus: prevByStatement.status,
        newStatus: next.status,
      });
    }
  }

  // Also include valid conflict summaries surfaced by the model if not already listed
  if (Array.isArray(aiChanges)) {
    for (const c of aiChanges) {
      if (!c || typeof c !== 'object') continue;
      if (
        c.kind === 'conflict' &&
        typeof c.category === 'string' &&
        CATEGORY_SET.has(c.category) &&
        typeof c.summary === 'string' &&
        c.summary.trim().length > 0
      ) {
        pushUnique({
          kind: 'conflict',
          category: c.category as BriefCategory,
          summary: c.summary.trim(),
        });
      }
    }
  }

  if (changes.length === 0) {
    pushUnique({
      kind: 'updated',
      category: 'deliverables',
      summary: 'No confirmed facts changed based on this reply. Existing points were re-checked.',
    });
  }

  return changes;
}
