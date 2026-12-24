import { useRef, useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { computeStreak, effectiveStatus, isUploadable, reasonOf } from '../lib/status';
import { fmtDateIST, todayIST } from '../lib/time';
import { skipItem, submitPhoto, togglePractice, undoSkip } from '../lib/data';
import { compressImage } from '../lib/image';
import { useAllData, useNow, usePhotoSrc } from '../hooks';
import { AppShell, Btn, Chip, MarksBadge, Sheet, STATUS_BORDER, StatusPill, StreakChip, TAG_LABEL, toast } from '../components/ui';
import { BONUS_SLOTS, MAIN_SLOTS, SKIP_REASONS, type ItemStatus, type SkipReason, type TestItem } from '../lib/types';
import type { DayPlan } from '../lib/types';

const REASON_ICON: Record<SkipReason, string> = {
  heavy_homework: '📚',
  school_test_tomorrow: '📝',
  not_feeling_well: '🤒',
  need_morning_time: '⏰',
  missed_deadline: '⌛',
};
const REASON_KEY: Record<SkipReason, 'rHeavy' | 'rTest' | 'rUnwell' | 'rMorning' | 'rMissed'> = {
  heavy_homework: 'rHeavy',
  school_test_tomorrow: 'rTest',
  not_feeling_well: 'rUnwell',
  need_morning_time: 'rMorning',
  missed_deadline: 'rMissed',
};

export default function Today() {
  const { tr } = useI18n();
  const { me } = useAuth();
  const now = useNow();
  const today = todayIST(new Date(now));

  const day = useLiveQuery(() => db.day_plans.get(today), [today]) as DayPlan | undefined;
  const items = useLiveQuery(() => db.test_items.where('date').equals(today).filter((i) => !i.deleted).toArray(), [today], []) as TestItem[];
  const practice = useLiveQuery(() => db.pyq_questions.where('practice_date').equals(today).filter((q) => !q.deleted).toArray(), [today], []);
  const { days, items: allItems } = useAllData();
  const streak = computeStreak(today, days, allItems, now);

  const dayType = day?.day_type ?? 'normal';
  const bySlot = new Map(items.map((i) => [i.slot, i]));

  const fileRef = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<TestItem | null>(null);
  const [skipTarget, setSkipTarget] = useState<TestItem | null>(null);
  const [busy, setBusy] = useState(false);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !target) return;
    setBusy(true);
    try {
      const blob = await compressImage(file, 1200, 0.8);
      await submitPhoto(target.id, blob, me?.name || 'Sister');
      toast(tr.saved);
    } catch {
      toast('Could not save that photo. Try again.');
    } finally {
      setBusy(false);
      setTarget(null);
    }
  }

  async function pickSkip(reason: SkipReason) {
    if (!skipTarget) return;
    await skipItem(skipTarget.id, reason);
    setSkipTarget(null);
    toast(`${tr[REASON_KEY[reason]]} ✓`);
  }

  const snap = (item: TestItem) => {
    setTarget(item);
    fileRef.current?.click();
  };

  const renderCard = (slot: (typeof MAIN_SLOTS)[number] | (typeof BONUS_SLOTS)[number]) => (
    <TaskCard
      key={slot}
      slot={slot}
      item={bySlot.get(slot)}
      nowMs={now}
      busy={busy}
      onSnap={snap}
      onSkip={(it) => setSkipTarget(it)}
      onUndo={(it) => {
        void undoSkip(it.id);
        toast(tr.undone);
      }}
    />
  );

  return (
    <AppShell title={tr.today} role="sister" right={<StreakChip days={streak} />}>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onFile} />

      <section className="rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 p-5 text-white shadow-lg">
        <p className="text-2xl font-extrabold">
          {tr.hi}, {me?.name} 👋
        </p>
        <p className="text-sm font-semibold opacity-90">{fmtDateIST(today)} · IST</p>
        <p className="mt-3 text-4xl font-black">
          🔥 {streak} <span className="text-lg font-bold">{tr.streak}</span>
        </p>
        {dayType === 'rest_day' && <p className="mt-2 text-sm font-semibold opacity-90">{tr.streakFrozen}</p>}
      </section>

      {dayType === 'rest_day' ? (
        <section className="mt-5 rounded-3xl bg-sky-100 p-6 text-center shadow">
          <p className="text-3xl font-black text-sky-900">{tr.restTitle}</p>
          <p className="mt-2 text-lg text-sky-900">{tr.restBody}</p>
        </section>
      ) : (
        <div className="mt-5 grid gap-5">{MAIN_SLOTS.map(renderCard)}</div>
      )}

      {dayType === 'bonus_revision' && (
        <section className="mt-8">
          <h2 className="mb-3 text-2xl font-black">🌟 {tr.bonus}</h2>
          {BONUS_SLOTS.some((s) => bySlot.has(s)) ? (
            <div className="grid gap-5">{BONUS_SLOTS.filter((s) => bySlot.has(s)).map(renderCard)}</div>
          ) : (
            <p className="rounded-2xl bg-white p-5 text-lg text-slate-600">{tr.bonusEmpty}</p>
          )}
        </section>
      )}

      {practice.length > 0 && dayType !== 'rest_day' && (
        <section className="mt-8">
          <h2 className="mb-3 text-2xl font-black">⭐ {tr.practice}</h2>
          <div className="grid gap-3">
            {practice.map((q) => (
              <div key={q.id} className="rounded-2xl bg-white p-4 shadow-sm">
                <Chip tone="indigo">
                  {q.tier} Marks · {q.subject}
                </Chip>
                <p className="mt-2 text-lg leading-relaxed">{q.text}</p>
                <button className="mt-2 text-sm font-bold text-rose-600 underline" onClick={() => void togglePractice(q.id)}>
                  Remove
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <Sheet open={!!skipTarget} onClose={() => setSkipTarget(null)} title={tr.skip}>
        <p className="mb-4 text-lg font-semibold text-slate-600">{tr.pickReason}</p>
        <div className="grid grid-cols-1 gap-3">
          {SKIP_REASONS.map((r) => (
            <button
              key={r}
              onClick={() => void pickSkip(r)}
              className="flex min-h-[80px] items-center gap-4 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-left text-xl font-extrabold active:scale-[.98]"
            >
              <span className="text-4xl">{REASON_ICON[r]}</span>
              <span>
                {tr[REASON_KEY[r]]}
                {r === 'need_morning_time' && <span className="block text-sm font-semibold text-amber-800">{tr.rMorningHint}</span>}
              </span>
            </button>
          ))}
        </div>
        <Btn variant="ghost" className="mt-4 w-full" onClick={() => setSkipTarget(null)}>
          {tr.cancel}
        </Btn>
      </Sheet>
    </AppShell>
  );
}

interface CardProps {
  slot: string;
  item?: TestItem;
  nowMs: number;
  busy: boolean;
  onSnap: (i: TestItem) => void;
  onSkip: (i: TestItem) => void;
  onUndo: (i: TestItem) => void;
}

function TaskCard({ slot, item, nowMs, busy, onSnap, onSkip, onUndo }: CardProps) {
  const { tr } = useI18n();
  const photo = usePhotoSrc(item?.id, item?.photo_path);

  if (!item) {
    return (
      <div className="rounded-3xl border-2 border-dashed border-slate-300 bg-white/60 p-5 text-lg font-semibold text-slate-500">
        {slot} · {tr.notAssigned}
      </div>
    );
  }

  const st: ItemStatus = effectiveStatus(item, nowMs);
  const canSnap = isUploadable(st);
  const canSkip = !item.submitted_at && (st === 'pending' || (st === 'until_8am' && !item.skip_reason));
  const canUndo = st === 'until_8am' && !!item.skip_reason;
  const hasScore = typeof item.score === 'number';
  const reasonLabel = st === 'skipped' ? tr[REASON_KEY[reasonOf(item) as SkipReason] ?? 'rMissed'] : null;

  return (
    <article className={`rounded-3xl border-l-[10px] bg-white p-5 shadow-md ${STATUS_BORDER[st]}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-black uppercase tracking-wide text-slate-500">
            {item.slot} · {item.subject}
          </p>
          <div className="mt-1">
            <MarksBadge max={item.max_marks} />
          </div>
        </div>
        <StatusPill status={st} />
      </div>

      <h3 className="mt-3 text-xl font-extrabold leading-snug">{item.chapter || item.subject}</h3>
      <p className="mt-1 whitespace-pre-wrap text-lg leading-relaxed text-slate-700">{item.prompt}</p>
      {item.tag !== 'none' && (
        <div className="mt-2">
          <Chip tone="indigo">
            {TAG_LABEL[item.tag]}
            {item.tag_ref ? ` · ${item.tag_ref}` : ''}
          </Chip>
        </div>
      )}

      {st === 'until_8am' && <p className="mt-3 rounded-2xl bg-amber-100 p-3 text-base font-bold text-amber-900">⏰ {tr.upload8}</p>}
      {st === 'redo' && <p className="mt-3 rounded-2xl bg-rose-100 p-3 text-base font-bold text-rose-800">🔁 {tr.redoNote}</p>}
      {st === 'skipped' && reasonLabel && <p className="mt-3 rounded-2xl bg-zinc-100 p-3 font-semibold text-zinc-700">{reasonLabel}</p>}

      {item.submitted_at && (st === 'done' || st === 'done_morning_grace') && (
        <div className="mt-4 rounded-2xl bg-emerald-50 p-4">
          {hasScore ? (
            <p className="text-3xl font-black text-emerald-800">
              {item.score} / {item.max_marks} <span className="text-lg font-bold">{tr.marks}</span>
            </p>
          ) : (
            <p className="font-semibold text-emerald-800">Uploaded. Waiting for mentor marks…</p>
          )}
          {item.feedback.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {item.feedback.map((f) => (
                <Chip key={f} tone={f.includes('Clean') || f.includes('neat') ? 'green' : 'red'}>
                  {f}
                </Chip>
              ))}
            </div>
          )}
          {item.comment && <p className="mt-3 text-base">
            <span className="font-bold">{tr.feedback}: </span>
            {item.comment}
          </p>}
          {item.reactions && <p className="mt-2 text-3xl">{item.reactions}</p>}
        </div>
      )}

      {photo && item.submitted_at && (
        <img src={photo} alt={`${item.slot} answer`} className="mt-4 max-h-64 w-full rounded-2xl object-contain bg-slate-100" />
      )}

      {(canSnap || canSkip || canUndo) && (
        <div className="mt-5 grid gap-3">
          {canSnap && (
            <Btn size="lg" variant="success" disabled={busy} onClick={() => onSnap(item)}>
              📸 {busy ? tr.saving : tr.snap}
            </Btn>
          )}
          {canSkip && (
            <Btn size="lg" variant="warn" onClick={() => onSkip(item)}>
              ⏭️ {tr.skip}
            </Btn>
          )}
          {canUndo && (
            <Btn variant="outline" onClick={() => onUndo(item)}>
              ↩︎ {tr.undo}
            </Btn>
          )}
        </div>
      )}
    </article>
  );
}
