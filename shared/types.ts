export const CATEGORIES = [
  'deliverables',
  'features',
  'pages',
  'content',
  'design',
  'deadline',
  'budget',
  'responsibilities',
  'constraints',
  'definition of done',
] as const;

export type BriefCategory = (typeof CATEGORIES)[number];

export const REQUIRED_CHECKLIST_CATEGORIES: readonly BriefCategory[] = [
  'pages',
  'features',
  'content',
  'deadline',
  'budget',
  'definition of done',
];

export const CATEGORY_LABELS: Record<BriefCategory, string> = {
  deliverables: 'Deliverables',
  features: 'Features',
  pages: 'Pages',
  content: 'Content',
  design: 'Design',
  deadline: 'Deadline',
  budget: 'Budget',
  responsibilities: 'Responsibilities',
  constraints: 'Constraints',
  'definition of done': 'Definition of done',
};

export const QUESTION_ORDER: readonly BriefCategory[] = [
  // Scope and features
  'deliverables',
  'features',
  'pages',
  'definition of done',
  'constraints',
  'responsibilities',
  // Deadline and budget
  'deadline',
  'budget',
  // Content
  'content',
  // Design
  'design',
];

export const STATUSES = ['Confirmed', 'Unclear', 'Missing'] as const;
export type PointStatus = (typeof STATUSES)[number];

export const PRIORITIES = ['high', 'medium', 'low'] as const;
export type PointPriority = (typeof PRIORITIES)[number];

export type QuoteSource = 'original' | 'reply' | 'none';

export interface QuoteMatchRange {
  start: number;
  end: number;
  source: 'original' | 'reply';
  replyIndex?: number;
}

export interface BriefPoint {
  id: string;
  category: BriefCategory;
  statement: string;
  status: PointStatus;
  quote: string;
  question: string;
  priority: PointPriority;
  source: QuoteSource;
  matchRange?: QuoteMatchRange | null;
  flaggedVagueWords?: string[];
  downgradedReason?: 'quote_not_found' | 'vague_word' | 'conflict' | 'checklist_rule' | null;
}

export interface ChangeEntry {
  kind: 'added_confirmed' | 'added_unclear' | 'added_missing' | 'status_changed' | 'conflict' | 'updated';
  category: BriefCategory;
  summary: string;
  previousStatus?: PointStatus;
  newStatus?: PointStatus;
}

export interface AnalyseResponse {
  points: BriefPoint[];
  meta: {
    redactedCount: number;
    quoteDowngrades: number;
    vagueDowngrades: number;
    checklistAdditions: number;
    modelUsed: string;
  };
}

export interface ReplyUpdateResponse {
  points: BriefPoint[];
  changes: ChangeEntry[];
  meta: {
    redactedCount: number;
    quoteDowngrades: number;
    vagueDowngrades: number;
    checklistAdditions: number;
    modelUsed: string;
  };
}

export interface ApiErrorResponse {
  error: string;
  retryable?: boolean;
}

export const EXAMPLE_REQUEST =
  'Hi, I need a modern website for my bakery quickly. It should show our menu and have a contact form. I will send the photos.';

export const MIN_REQUEST_CHARS = 20;
export const MAX_REQUEST_CHARS = 5000;
