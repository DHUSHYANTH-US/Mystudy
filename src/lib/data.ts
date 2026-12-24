import { db, photoId } from './db';
import { supabase } from './supabase';
import { notify } from './notify';
import { SAMPLE_PYQ, SAMPLE_TODAY } from './seed';
import { addDays, fmtTimeIST, morningGraceISO, todayIST } from './time';
import {
  SLIP_CHIPS,
  type DayType,
  type MarkTier,
  type MistakeEntry,
  type OfflinePdf,
  type PyqQuestion,
  type RequestKind,
  type RequestRow,
  type SkipReason,
  type Slot,
  type Subject,
  type TestItem,
} from './types';

/* ------------------------------------------------------------------ */
/* Low-level write helper: every write stamps updated_at and marks dirty */
/* ------------------------------------------------------------------ */

export const nowIso = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();
type TableName = 'day_plans' | 'test_items' | 'pyq_questions' | 'offline_pdfs' | 'mistake_vault' | 'requests';

export async function putRow(name: TableName, row: Record<string, any>): Promise<any> {
  const r = { ...row, updated_at: nowIso(), dirty: 1 };
  await (db as any)[name].put(r);
  window.dispatchEvent(new Event('sslc:dirty'));
  return r;
}

/* ----------------------------- Day plans ----------------------------- */

export async function ensureDay(date: string) {
  const ex = await db.day_plans.get(date);
  if (ex) return ex;
  return putRow('day_plans', { id: date, date, day_type: 'normal', deleted: false });
}

export async function setDayType(date: string, day_type: DayType) {
  const d = await ensureDay(date);
  return putRow('day_plans', { ...d, day_type });
}

/* ----------------------------- Test items ---------------------------- */

/** Create or update the item in a slot (one item per date+slot). */
export async function saveItem(date: string, slot: Slot, patch: Partial<TestItem>, id?: string) {
  await ensureDay(date);
  const existing = id
    ? await db.test_items.get(id)
    : await db.test_items.where('date').equals(date).filter((i) => i.slot === slot && !i.deleted).first();
  const base: TestItem = existing ?? {
    id: newId(),
    date,
    slot,
    subject: 'Maths',
    chapter: '',
    prompt: '',
    max_marks: 2,
    tag: 'none',
    tag_ref: '',
    photo_path: null,
    photo_paths: [],
    submitted_at: null,
    skip_reason: null,
    skip_at: null,
    grace_deadline: null,
    redo: false,
    score: null,
    feedback: [],
    comment: '',
    approved: false,
    reactions: '',
    deleted: false,
    updated_at: nowIso(),
  };
  return putRow('test_items', { ...base, ...patch, date, slot, deleted: false });
}

export async function deleteItem(id: string) {
  const item = await db.test_items.get(id);
  if (!item) return;
  await db.photos.where('item_id').equals(id).delete();
  return putRow('test_items', { ...item, deleted: true });
}

/** Copy the Q1–Q4 plan from one day to the next N days (only fills empty slots). */
export async function copyPlanForward(fromDate: string, n = 6) {
  const src = await db.test_items.where('date').equals(fromDate).filter((i) => !i.deleted).toArray();
  for (let k = 1; k <= n; k++) {
    const d = addDays(fromDate, k);
    for (const s of src) {
      const ex = await db.test_items.where('date').equals(d).filter((i) => i.slot === s.slot && !i.deleted).first();
      if (!ex) {
        await saveItem(d, s.slot, { subject: s.subject, chapter: s.chapter, prompt: s.prompt, max_marks: s.max_marks, tag: s.tag, tag_ref: s.tag_ref });
      }
    }
  }
}

/** Sister uploads one or more (already compressed) notebook pages for a task. */
export async function submitPhotos(itemId: string, blobs: Blob[], who = 'Sister') {
  const item = await db.test_items.get(itemId);
  if (!item) return;
  if (!blobs.length) return;

  // replace whatever was there before — a fresh submission is a fresh set of pages
  await db.photos.where('item_id').equals(itemId).delete();
  for (let i = 0; i < blobs.length; i++) {
    await db.photos.put({ id: photoId(itemId, i), item_id: itemId, blob: blobs[i], path: null });
  }

  const row = await putRow('test_items', {
    ...item,
    photo_path: null,
    photo_paths: [],
    submitted_at: nowIso(),
    skip_reason: null,
    skip_at: null,
    grace_deadline: null,
    redo: false,
    approved: false,
  });
  const pages = blobs.length > 1 ? ` (${blobs.length} pages)` : '';
  void notify(`📸 ${who} uploaded ${item.slot} (${item.subject}${item.chapter ? ' · ' + item.chapter : ''}, ${item.max_marks} marks)${pages} at ${fmtTimeIST(row.submitted_at)} IST`);
  return row;
}

/** Adds more pages to an answer that was already submitted (keeps the original submit time). */
export async function addPages(itemId: string, blobs: Blob[], who = 'Sister') {
  const item = await db.test_items.get(itemId);
  if (!item || !blobs.length) return;
  const existing = await db.photos.where('item_id').equals(itemId).count();
  for (let i = 0; i < blobs.length; i++) {
    await db.photos.put({ id: photoId(itemId, existing + i), item_id: itemId, blob: blobs[i], path: null });
  }
  const row = await putRow('test_items', {
    ...item,
    submitted_at: item.submitted_at ?? nowIso(),
    skip_reason: null,
    skip_at: null,
    grace_deadline: null,
  });
  void notify(`📄 ${who} added ${blobs.length} more page(s) to ${item.slot} (${item.subject}) at ${fmtTimeIST(nowIso())} IST`);
  return row;
}

/** Removes one page from an answer (e.g. a blurred photo). */
export async function deletePage(itemId: string, page: number) {
  await db.photos.delete(photoId(itemId, page));
  window.dispatchEvent(new Event('sslc:dirty'));
}

/** Sister uploads a single (already compressed) notebook photo. */
export async function submitPhoto(itemId: string, blob: Blob, who = 'Sister') {
  return submitPhotos(itemId, [blob], who);
}

/** Sister picks a skip reason. "Need morning time" gets the 08:00 IST grace deadline. */
export async function skipItem(itemId: string, reason: SkipReason) {
  const item = await db.test_items.get(itemId);
  if (!item) return;
  const row = await putRow('test_items', {
    ...item,
    skip_reason: reason,
    skip_at: nowIso(),
    grace_deadline: reason === 'need_morning_time' ? morningGraceISO(item.date) : null,
  });
  void notify(`⏭️ ${item.slot} (${item.subject}) skipped: ${reason.replace(/_/g, ' ')} at ${fmtTimeIST(row.skip_at)} IST`);
  return row;
}

export async function undoSkip(itemId: string) {
  const item = await db.test_items.get(itemId);
  if (!item) return;
  return putRow('test_items', { ...item, skip_reason: null, skip_at: null, grace_deadline: null });
}

export interface MarkPatch {
  score: number | null;
  feedback: string[];
  comment: string;
  reactions: string;
  approved: boolean;
  redo: boolean;
}

/** Mentor marks an answer. Redo or slip chips feed the Mistake Vault automatically. */
export async function markItem(itemId: string, patch: MarkPatch) {
  const item = await db.test_items.get(itemId);
  if (!item) return;
  const score = patch.score === null ? null : Math.max(0, Math.min(item.max_marks, Math.round(patch.score)));
  const approved = patch.redo ? false : patch.approved;
  const row = await putRow('test_items', { ...item, ...patch, score, approved });
  const slips = patch.feedback.filter((f) => SLIP_CHIPS.includes(f));
  if (patch.redo || slips.length) {
    await upsertMistake(row as TestItem, [...(patch.redo ? ['Redo'] : []), ...slips]);
  }
  return row;
}

/* ----------------------------- Mistake vault ----------------------------- */

const REVISE_OFFSETS = [1, 3, 7]; // days after the original attempt

async function upsertMistake(item: TestItem, reasons: string[]) {
  const id = `m-${item.id}`;
  const ex = (await db.mistake_vault.get(id)) as MistakeEntry | undefined;
  const today = todayIST();
  const fresh = !ex || ex.resolved;
  const due = [addDays(item.date, REVISE_OFFSETS[0]), today].sort().pop()!;
  await putRow('mistake_vault', {
    ...(ex ?? {}),
    id,
    item_id: item.id,
    date: item.date,
    subject: item.subject,
    chapter: item.chapter,
    prompt: item.prompt,
    max_marks: item.max_marks,
    score: item.score,
    reasons: [...new Set([...(ex?.reasons ?? []), ...reasons])],
    stage: fresh ? 0 : ex!.stage,
    due_date: fresh ? due : ex!.due_date,
    resolved: fresh ? false : ex!.resolved,
    deleted: false,
  });
}

/** Mark a 1-3-7 revision done. Stage 2 → mastered. */
export async function reviseMistake(id: string) {
  const m = (await db.mistake_vault.get(id)) as MistakeEntry | undefined;
  if (!m) return;
  const next = m.stage + 1;
  if (next >= 3) {
    return putRow('mistake_vault', { ...m, stage: 3, resolved: true });
  }
  const due = [addDays(m.date, REVISE_OFFSETS[next]), todayIST()].sort().pop()!;
  return putRow('mistake_vault', { ...m, stage: next, due_date: due });
}

/* ----------------------------- PYQ bank ----------------------------- */

export async function savePyq(q: Partial<PyqQuestion> & Pick<PyqQuestion, 'subject' | 'tier' | 'text'>) {
  const id = q.id ?? newId();
  const ex = await db.pyq_questions.get(id);
  return putRow('pyq_questions', {
    exam_tag: 'Public Exam',
    year: new Date().getFullYear() - 1,
    chapter: '',
    pdf_id: null,
    practice_date: null,
    deleted: false,
    ...(ex ?? {}),
    ...q,
    id,
  });
}

export async function deletePyq(id: string) {
  const q = await db.pyq_questions.get(id);
  if (!q) return;
  return putRow('pyq_questions', { ...q, deleted: true });
}

/** "Practice Today" bookmark (toggles for today's IST date). */
export async function togglePractice(id: string) {
  const q = await db.pyq_questions.get(id);
  if (!q) return;
  const today = todayIST();
  return putRow('pyq_questions', { ...q, practice_date: q.practice_date === today ? null : today });
}

/** One-tap "Assign to Qn" from the PYQ bank into today's (or chosen) day plan. */
export async function assignPyqToSlot(q: PyqQuestion, slot: Slot, date = todayIST()) {
  return saveItem(date, slot, {
    subject: q.subject,
    chapter: q.chapter || `${q.exam_tag} ${q.year}`,
    prompt: q.text,
    max_marks: q.tier,
    tag: 'none',
    tag_ref: '',
  });
}

export async function savePdfImport(
  meta: { name: string; subject: Subject; exam_tag: string; year: number; tier: MarkTier },
  blob: Blob,
  questions: string[],
  chapter = '',
) {
  const id = newId();
  await db.pdf_blobs.put({ id, blob });
  await putRow('offline_pdfs', { id, ...meta, size: blob.size, storage_path: null, deleted: false });
  for (const text of questions) {
    await savePyq({ subject: meta.subject, tier: meta.tier, text, exam_tag: meta.exam_tag, year: meta.year, chapter, pdf_id: id });
  }
  return id;
}

export async function deletePdf(p: OfflinePdf) {
  await db.pdf_blobs.delete(p.id);
  return putRow('offline_pdfs', { ...p, deleted: true });
}

/** Opens the original PDF: from the device first, otherwise from Supabase Storage. */
export async function openPdf(p: OfflinePdf) {
  const local = await db.pdf_blobs.get(p.id);
  if (local) {
    window.open(URL.createObjectURL(local.blob), '_blank');
    return true;
  }
  if (supabase && p.storage_path) {
    const { data } = await supabase.storage.from('pyq-pdfs').createSignedUrl(p.storage_path, 3600);
    if (data) {
      window.open(data.signedUrl, '_blank');
      return true;
    }
  }
  return false;
}

/* -------------------- Auto carry-forward of the plan -------------------- */

const MAIN_SLOT_NAMES = ['Q1', 'Q2', 'Q3', 'Q4'];

/**
 * If the mentor was busy and never set today's tasks, today inherits the most recent
 * day that had a plan. Returns the date the plan was copied from (null = nothing to do).
 */
export async function autoCarryForward(today: string): Promise<string | null> {
  // Never override a day the mentor explicitly marked as a rest / bonus day.
  const plan = await db.day_plans.get(today);
  if (plan && plan.day_type !== 'normal') return null;

  const todays = await db.test_items.where('date').equals(today).filter((i) => !i.deleted).toArray();
  if (todays.some((i) => MAIN_SLOT_NAMES.includes(i.slot))) return null;

  const all = await db.test_items.filter((i) => !i.deleted && i.date < today).toArray();
  if (!all.length) return null;
  const latestDate = all.reduce((max, i) => (i.date > max ? i.date : max), '');
  if (!latestDate) return null;

  const src = all.filter((i) => i.date === latestDate && MAIN_SLOT_NAMES.includes(i.slot));
  if (!src.length) return null;

  for (const s of src) {
    await saveItem(today, s.slot, {
      subject: s.subject,
      chapter: s.chapter,
      prompt: s.prompt,
      max_marks: s.max_marks,
      tag: s.tag,
      tag_ref: s.tag_ref,
    });
  }
  return latestDate;
}

/* --------------------------- Student → mentor box --------------------------- */

export async function createRequest(body: string, kind: RequestKind = 'question'): Promise<RequestRow | undefined> {
  const text = body.trim();
  if (!text) return;
  const row = await putRow('requests', {
    id: newId(),
    author: 'sister',
    kind,
    body: text,
    reply: '',
    resolved: false,
    resolved_at: null,
    deleted: false,
  });
  void notify(`🙋 Manjari sent a ${kind}: ${text}`);
  return row as RequestRow;
}

export async function replyRequest(id: string, reply: string) {
  const r = (await db.requests.get(id)) as RequestRow | undefined;
  if (!r) return;
  const row = await putRow('requests', { ...r, reply: reply.trim(), resolved: reply.trim() ? true : r.resolved, resolved_at: reply.trim() ? nowIso() : r.resolved_at });

  // Ping the student's webhook if one is configured on this phone.
  if (reply.trim()) void notify(`🧑‍🏫 Mentor replied: ${reply.trim()}`);
  return row;
}

export async function resolveRequest(id: string, resolved = true) {
  const r = (await db.requests.get(id)) as RequestRow | undefined;
  if (!r) return;
  return putRow('requests', { ...r, resolved, resolved_at: resolved ? nowIso() : null });
}

export async function deleteRequest(id: string) {
  const r = (await db.requests.get(id)) as RequestRow | undefined;
  if (!r) return;
  return putRow('requests', { ...r, deleted: true });
}

/* ----------------------------- Seeding ----------------------------- */

/** First launch only: placeholder PYQs (both modes) + sample today plan (demo mode). */
export async function seedIfEmpty(demo: boolean) {
  if (await db.meta.get('seed_v1')) return;
  await db.meta.put({ key: 'seed_v1', value: true });
  for (const q of SAMPLE_PYQ) {
    if (!(await db.pyq_questions.get(q.id))) {
      await savePyq({ ...q, pdf_id: null, practice_date: null, deleted: false });
    }
  }
  if (demo) {
    const today = todayIST();
    await ensureDay(today);
    for (const s of SAMPLE_TODAY) {
      await saveItem(today, s.slot, { ...s }, `seed-${today}-${s.slot}`);
    }
  }
}

export type { MarkTier };
