import Dexie, { type Table } from 'dexie';
import type { DayPlan, MistakeEntry, OfflinePdf, PyqQuestion, RequestRow, TestItem } from './types';

/**
 * Local photo cache — one row per answer page.
 * `id` is `${itemId}::${pageIndex}`, `item_id` points at the task, `path` is the
 * Supabase Storage path once uploaded (null = still on this phone only).
 */
export interface PhotoRow {
  id: string;
  item_id: string;
  blob: Blob;
  path: string | null;
}
export interface PdfBlobRow {
  id: string;
  blob: Blob;
}
export interface MetaRow {
  key: string;
  value: unknown;
}

export const photoId = (itemId: string, page: number) => `${itemId}::${page}`;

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
  requests!: Table<RequestRow, string>;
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
    // v2: multi-page answers (photos gain item_id) + the student→mentor request box.
    this.version(2)
      .stores({
        day_plans: 'id, dirty',
        test_items: 'id, date, dirty',
        pyq_questions: 'id, tier, subject, practice_date, dirty',
        offline_pdfs: 'id, dirty',
        mistake_vault: 'id, item_id, dirty',
        requests: 'id, resolved, dirty',
        photos: 'id, item_id',
        pdf_blobs: 'id',
        meta: 'key',
      })
      .upgrade(async (tx) => {
        // v1 stored a single photo per task keyed by the task id; make it page 0 of that task.
        // Primary keys cannot be mutated in place, so re-key: write the new row, drop the old one.
        const photos: any[] = await tx.table('photos').toArray();
        for (const p of photos) {
          if (String(p.id).includes('::')) continue;
          const itemId = String(p.id);
          await tx.table('photos').put({ ...p, id: photoId(itemId, 0), item_id: itemId });
          await tx.table('photos').delete(itemId);
        }
        await tx
          .table('test_items')
          .toCollection()
          .modify((i: any) => {
            if (!Array.isArray(i.photo_paths)) i.photo_paths = i.photo_path ? [i.photo_path] : [];
          });
      });
  }
}

export const db = new SslcDB();
