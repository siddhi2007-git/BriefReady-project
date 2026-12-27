import {
  CATEGORIES,
  CATEGORY_LABELS,
  QUESTION_ORDER,
  type BriefCategory,
  type BriefPoint,
  type QuoteMatchRange,
} from '../../shared/types.ts';

export interface OrderedQuestion {
  id: string;
  category: BriefCategory;
  status: 'Unclear' | 'Missing';
  question: string;
  statement: string;
  groupLabel: string;
}

const GROUP_LABELS: Record<BriefCategory, string> = {
  deliverables: 'Scope and features',
  features: 'Scope and features',
  pages: 'Scope and features',
  'definition of done': 'Scope and features',
  constraints: 'Scope and features',
  responsibilities: 'Scope and features',
  deadline: 'Deadline and budget',
  budget: 'Deadline and budget',
  content: 'Content',
  design: 'Design',
};

export function buildConfirmedTextForCategory(
  category: BriefCategory,
  points: BriefPoint[],
): string {
  const confirmed = points.filter((p) => p.category === category && p.status === 'Confirmed');
  if (confirmed.length === 0) return '';
  return confirmed.map((p) => `- ${p.statement}`).join('\n');
}

export function getConfirmedDeliverables(points: BriefPoint[]): BriefPoint[] {
  return points.filter(
    (p) =>
      p.status === 'Confirmed' &&
      (p.category === 'deliverables' || p.category === 'features'),
  );
}

export function getOrderedOpenQuestions(points: BriefPoint[]): OrderedQuestion[] {
  const open = points.filter((p) => p.status === 'Unclear' || p.status === 'Missing');
  const orderMap = new Map<BriefCategory, number>(
    QUESTION_ORDER.map((cat, idx) => [cat, idx]),
  );

  const sorted = [...open].sort((a, b) => {
    const orderDiff = (orderMap.get(a.category) ?? 99) - (orderMap.get(b.category) ?? 99);
    if (orderDiff !== 0) return orderDiff;
    // Within same category, prioritize Unclear (direct contradictions/vagueness) slightly or high priority
    const prioRank = { high: 0, medium: 1, low: 2 };
    const prioDiff = prioRank[a.priority] - prioRank[b.priority];
    if (prioDiff !== 0) return prioDiff;
    if (a.status !== b.status) return a.status === 'Unclear' ? -1 : 1;
    return 0;
  });

  const seen = new Set<string>();
  const result: OrderedQuestion[] = [];
  for (const pt of sorted) {
    const q = pt.question.trim();
    if (!q) continue;
    const norm = q.toLowerCase().replace(/\s+/g, ' ');
    if (seen.has(norm)) continue;
    seen.add(norm);
    result.push({
      id: pt.id,
      category: pt.category,
      status: pt.status === 'Unclear' ? 'Unclear' : 'Missing',
      question: q,
      statement: pt.statement,
      groupLabel: GROUP_LABELS[pt.category],
    });
  }

  return result;
}

export function formatPlainTextBrief(
  fieldValues: Record<BriefCategory, string>,
  editedFlags: Record<BriefCategory, boolean>,
  deliverables: BriefPoint[],
  checkedDeliverableIds: Set<string>,
): string {
  const lines: string[] = ['PROJECT BRIEF (DRAFT)', 'Generated with BriefReady', ''];

  lines.push('DELIVERABLES CHECKLIST');
  if (deliverables.length === 0) {
    lines.push('- To be confirmed');
  } else {
    for (const item of deliverables) {
      const box = checkedDeliverableIds.has(item.id) ? '[x]' : '[ ]';
      lines.push(`${box} ${item.statement}`);
    }
  }
  lines.push('');

  for (const cat of CATEGORIES) {
    const label = CATEGORY_LABELS[cat].toUpperCase();
    const rawVal = (fieldValues[cat] ?? '').trim();
    const header = editedFlags[cat] ? `${label} (Edited)` : label;
    lines.push(header);
    lines.push(rawVal.length > 0 ? rawVal : 'To be confirmed');
    lines.push('');
  }

  return lines.join('\n').trim();
}

export function formatPlainTextQuestions(questions: OrderedQuestion[]): string {
  if (questions.length === 0) {
    return 'All key details are confirmed. No open questions remain.';
  }
  const lines: string[] = [
    'Hi,',
    '',
    'Thank you for sharing your project request. To make sure our brief is accurate before we begin, could you please confirm the following details?',
    '',
  ];

  questions.forEach((q, idx) => {
    lines.push(`${idx + 1}. [${CATEGORY_LABELS[q.category]}] ${q.question}`);
  });

  lines.push('');
  lines.push('Thanks very much — once these are confirmed, we can finalise the brief.');
  return lines.join('\n');
}

export function splitTextByRange(
  text: string,
  range: Pick<QuoteMatchRange, 'start' | 'end'> | null,
): { before: string; match: string; after: string } | null {
  if (!range) return null;
  if (range.start < 0 || range.end <= range.start || range.end > text.length) return null;
  return {
    before: text.slice(0, range.start),
    match: text.slice(range.start, range.end),
    after: text.slice(range.end),
  };
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below for restricted iframe permissions
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
