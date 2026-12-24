import Dexie, { type Table } from 'dexie';
import type { DayPlan, MistakeEntry, OfflinePdf, PyqQuestion, TestItem } from './types';

/** Local photo cache. `path` is the Supabase Storage path once uploaded (null = pending). */
export interface PhotoRow { id: string; blob: Blob; path: string | null }
export interface PdfBlobRow { id: string; blob: Blob }
export interface MetaRow { key: string; value: unknown }

/**
 * IndexedDB is the source of truth on each phone (works 100% offline).
 * When Supabase is configured, `lib/sync.ts` pushes dirty rows and pulls the other person's changes.
 */
class SslcDB extends Dexie {
  day_plans!: Table<DayPlan, string>;
  test_items!: Table<TestItem, string>;
  pyq_questions!: Table<PyqQuestion, string>;
  offline_pdfs!: Table<OfflinePdf, string>;
  mistake_vault!: Table<MistakeEntry, string>;
  photos!: Table<PhotoRow, string>;
  pdf_blobs!: Table<PdfBlobRow, string>;
  meta!: Table<MetaRow, string>;

  constructor() {
    super('sslc-buddy');
    this.version(1).stores({
      day_plans: 'id, dirty',
      test_items: 'id, date, dirty',
      pyq_questions: 'id, tier, subject, practice_date, dirty',
      offline_pdfs: 'id, dirty',
      mistake_vault: 'id, item_id, dirty',
      photos: 'id',
      pdf_blobs: 'id',
      meta: 'key',
    });
  }
}

export const db = new SslcDB();
