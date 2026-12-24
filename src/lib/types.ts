export type Role = 'sister' | 'mentor';
export type DayType = 'normal' | 'rest_day' | 'bonus_revision';

export const SUBJECTS = ['Maths', 'Science', 'Social Science', 'Tamil', 'English'] as const;
export type Subject = (typeof SUBJECTS)[number];

export const TIERS = [2, 5, 8] as const;
export type MarkTier = (typeof TIERS)[number];

export const MAIN_SLOTS = ['Q1', 'Q2', 'Q3', 'Q4'] as const;
export const BONUS_SLOTS = ['B1', 'B2', 'B3'] as const;
export type Slot = (typeof MAIN_SLOTS)[number] | (typeof BONUS_SLOTS)[number];

export const TAG_KINDS = ['none', 'compulsory', 'creative', 'unit_exercise', 'graph', 'geometry', 'diagram', 'map'] as const;
export type TagKind = (typeof TAG_KINDS)[number];

export const SKIP_REASONS = ['heavy_homework', 'school_test_tomorrow', 'not_feeling_well', 'need_morning_time'] as const;
export type SkipReason = (typeof SKIP_REASONS)[number] | 'missed_deadline';

export type ItemStatus = 'pending' | 'until_8am' | 'done' | 'done_morning_grace' | 'redo' | 'skipped';

export const SLIP_CHIPS = ['Check sign', 'Missing unit', 'Skipped step', 'Label diagram'];
export const PRAISE_CHIPS = ['Clean steps', 'Scale & axes neat'];
export const REACTIONS = ['👏', '🌟', '💪', '🤔', '❤️'];
export const EXAM_TAGS = ['Public Exam', 'Quarterly', 'Half-Yearly', 'PTA/Model', 'Other'];

/** One row per IST calendar date. id === date (YYYY-MM-DD). */
export interface DayPlan {
  id: string;
  date: string;
  day_type: DayType;
  deleted: boolean;
  updated_at: string;
  dirty?: number;
}

export interface TestItem {
  id: string;
  date: string;
  slot: Slot;
  subject: Subject;
  chapter: string;
  prompt: string;
  max_marks: MarkTier;
  tag: TagKind;
  tag_ref: string;
  photo_path: string | null;
  /** every page of the answer (multi-page uploads); photo_path mirrors the first page */
  photo_paths: string[];
  submitted_at: string | null;
  skip_reason: SkipReason | null;
  skip_at: string | null;
  grace_deadline: string | null;
  redo: boolean;
  score: number | null;
  feedback: string[];
  comment: string;
  approved: boolean;
  reactions: string;
  deleted: boolean;
  updated_at: string;
  dirty?: number;
}

export interface PyqQuestion {
  id: string;
  subject: Subject;
  exam_tag: string;
  year: number;
  tier: MarkTier;
  chapter: string;
  text: string;
  pdf_id: string | null;
  practice_date: string | null;
  deleted: boolean;
  updated_at: string;
  dirty?: number;
}

export interface OfflinePdf {
  id: string;
  name: string;
  subject: Subject;
  exam_tag: string;
  year: number;
  tier: MarkTier;
  size: number;
  storage_path: string | null;
  deleted: boolean;
  updated_at: string;
  dirty?: number;
}

export const REQUEST_KINDS = ['question', 'request', 'doubt', 'help'] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];

/** Student → mentor note ("ma'am, I have a doubt in Ex 6.2"). Synced like every other row. */
export interface RequestRow {
  id: string;
  author: Role;
  kind: RequestKind;
  body: string;
  reply: string;
  resolved: boolean;
  resolved_at: string | null;
  deleted: boolean;
  updated_at: string;
  dirty?: number;
}

export interface MistakeEntry {
  id: string;
  item_id: string;
  date: string;
  subject: Subject;
  chapter: string;
  prompt: string;
  max_marks: MarkTier;
  score: number | null;
  reasons: string[];
  stage: number; // 0 = fresh (due +1d), 1 = (due +3d), 2 = (due +7d), 3 = mastered
  due_date: string;
  resolved: boolean;
  deleted: boolean;
  updated_at: string;
  dirty?: number;
}
