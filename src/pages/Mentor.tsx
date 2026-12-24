import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { useAuth } from '../lib/auth';
import { computeStreak, effectiveStatus, marksInRange, skipSummary, weekGrid, reasonOf, chapterAccuracy } from '../lib/status';
import { addDays, fmtDayShort, todayIST } from '../lib/time';
import { copyPlanForward, deleteItem, markItem, saveItem, setDayType } from '../lib/data';
import { getWebhook, setWebhook, testWebhook } from '../lib/notify';
import { useAllData, useNow, usePhotoSrc } from '../hooks';
import { AppShell, Btn, Chip, MarksBadge, Sheet, StatusPill, StreakChip, TAG_LABEL, toast } from '../components/ui';
import { PhotoViewer } from '../components/PhotoViewer';
import {
  BONUS_SLOTS,
  MAIN_SLOTS,
  PRAISE_CHIPS,
  REACTIONS,
  SLIP_CHIPS,
  SUBJECTS,
  TAG_KINDS,
  TIERS,
  type DayType,
  type MarkTier,
  type Slot,
  type Subject,
  type TagKind,
  type TestItem,
} from '../lib/types';
import type { DayPlan } from '../lib/types';

const DAY_TYPES: [DayType, string][] = [
  ['normal', 'Normal'],
  ['rest_day', 'Rest day'],
  ['bonus_revision', 'Bonus revision'],
];

const OUTCOME_ICON = { done: '✅', rest: '🌿', open: '⏳', missed: '❌', empty: '·' } as const;
const OUTCOME_CELL = {
  done: 'bg-emerald-100 text-emerald-900',
  rest: 'bg-sky-100 text-sky-900',
  open: 'bg-amber-100 text-amber-900',
  missed: 'bg-rose-100 text-rose-900',
  empty: 'bg-slate-100 text-slate-400',
} as const;

export default function Mentor() {
  const { me } = useAuth();
  const now = useNow();
  const today = todayIST(new Date(now));
  const [selected, setSelected] = useState(today);
  const [markId, setMarkId] = useState<string | null>(null);
  const [customDate, setCustomDate] = useState('');

  const day = useLiveQuery(() => db.day_plans.get(selected), [selected]) as DayPlan | undefined;
  const dayItems = useLiveQuery(
    () => db.test_items.where('date').equals(selected).filter((i) => !i.deleted).toArray(),
    [selected],
    [] as TestItem[],
  );
  const { days, items: all } = useAllData();
  const awaiting = all
    .filter((i) => i.submitted_at && !i.approved && !i.redo)
    .sort((a, b) => (a.date === b.date ? (a.slot > b.slot ? 1 : -1) : a.date < b.date ? -1 : 1));

  const dayType = (day?.day_type ?? 'normal') as DayType;
  const slots: Slot[] = dayType === 'bonus_revision' ? [...MAIN_SLOTS, ...BONUS_SLOTS] : [...MAIN_SLOTS];
  const bySlot = new Map(dayItems.map((i) => [i.slot, i]));

  const streak = computeStreak(today, days, all, now);
  const grid = weekGrid(today, days, all, now);
  const weekFrom = addDays(today, -6);
  const weekMarks = marksInRange(all, weekFrom, today);
  const skips = skipSummary(all, weekFrom, today, now);
  const dates = [-1, 0, 1, 2, 3, 4, 5].map((n) => addDays(today, n));

  return (
    <AppShell title={`Hi ${me?.name ?? 'Mentor'}`} role="mentor" right={<StreakChip days={streak} />}>
      {/* Awaiting review */}
      <section className="rounded-3xl bg-white p-4 shadow">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold">Review & marking queue</h2>
          <Chip tone={awaiting.length ? 'red' : 'green'}>{awaiting.length} waiting</Chip>
        </div>
        {awaiting.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500">All caught up. Nothing waiting for marks.</p>
        ) : (
          <div className="mt-3 grid gap-2">
            {awaiting.slice(0, 8).map((i) => (
              <button key={i.id} onClick={() => { setSelected(i.date); setMarkId(i.id); }} className="flex min-h-[52px] items-center justify-between gap-3 rounded-2xl bg-slate-50 p-3 text-left">
                <span className="min-w-0">
                  <span className="block text-sm font-bold">
                    {i.date} · {i.slot} · {i.subject}
                  </span>
                  <span className="block truncate text-xs text-slate-500">{i.prompt}</span>
                </span>
                <MarksBadge max={i.max_marks} />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* 7-day pre-loader */}
      <section className="mt-5">
        <h2 className="mb-2 text-lg font-extrabold">Plan the week</h2>
        <div className="grid grid-cols-7 gap-1.5">
          {dates.map((d) => (
            <button
              key={d}
              onClick={() => setSelected(d)}
              className={`flex min-h-[64px] flex-col items-center justify-center rounded-2xl text-xs font-bold ${d === selected ? 'bg-indigo-600 text-white' : 'bg-white shadow-sm'}`}
            >
              <span>{fmtDayShort(d)}</span>
              <span className="text-base">{Number(d.slice(8))}</span>
              {d === today && <span className="text-[10px] opacity-80">today</span>}
            </button>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <input type="date" value={customDate} onChange={(e) => setCustomDate(e.target.value)} className="min-h-[44px] flex-1 rounded-xl border-2 border-slate-300 px-3" />
          <Btn variant="outline" disabled={!customDate} onClick={() => setSelected(customDate)}>
            Go
          </Btn>
        </div>
      </section>

      {/* Day type */}
      <section className="mt-5 rounded-3xl bg-white p-4 shadow">
        <p className="mb-2 text-sm font-black uppercase tracking-wide text-slate-500">Day type · {selected}</p>
        <div className="grid grid-cols-3 gap-2">
          {DAY_TYPES.map(([v, label]) => (
            <button
              key={v}
              onClick={() => void setDayType(selected, v)}
              className={`min-h-[52px] rounded-2xl px-2 text-sm font-bold ${dayType === v ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn size="sm" variant="outline" onClick={async () => { await copyPlanForward(selected, 6); toast('Copied to the next 6 days'); }}>
            Copy this plan to next 6 days
          </Btn>
        </div>
      </section>

      {/* Task builder */}
      <section className="mt-5 space-y-4">
        <h2 className="text-lg font-extrabold">Tasks for {selected}</h2>
        {dayType === 'rest_day' && <p className="rounded-2xl bg-sky-100 p-3 text-sm font-semibold text-sky-900">Rest day: the sister sees no upload buttons and the streak is frozen.</p>}
        {slots.map((s) => (
          <SlotEditor key={s} date={selected} slot={s} item={bySlot.get(s)} nowMs={now} onReview={(id) => setMarkId(id)} />
        ))}
      </section>

      {/* Review queue for the selected day */}
      <section className="mt-6 rounded-3xl bg-white p-4 shadow">
        <h2 className="text-lg font-extrabold">Answers on {selected}</h2>
        <div className="mt-3 grid gap-2">
          {dayItems.filter((i) => i.submitted_at).length === 0 && <p className="text-sm text-slate-500">No uploads yet.</p>}
          {dayItems
            .filter((i) => i.submitted_at)
            .map((i) => (
              <button key={i.id} onClick={() => setMarkId(i.id)} className="flex min-h-[56px] items-center justify-between gap-3 rounded-2xl bg-slate-50 p-3 text-left">
                <span>
                  <span className="block font-bold">
                    {i.slot} · {i.subject}
                  </span>
                  <span className="text-xs text-slate-500">
                    {i.score !== null ? `${i.score}/${i.max_marks} marks` : 'Not marked'}
                  </span>
                </span>
                <StatusPill status={effectiveStatus(i, now)} />
              </button>
            ))}
        </div>
      </section>

      {/* Weekly consistency */}
      <section className="mt-6 rounded-3xl bg-white p-4 shadow">
        <h2 className="text-lg font-extrabold">Weekly consistency</h2>
        <div className="mt-3 grid grid-cols-7 gap-1.5">
          {grid.map((g) => (
            <div key={g.date} className={`flex flex-col items-center rounded-xl p-2 text-xs font-bold ${OUTCOME_CELL[g.outcome]}`}>
              <span>{fmtDayShort(g.date)}</span>
              <span className="text-lg">{OUTCOME_ICON[g.outcome]}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Stat label="Streak" value={`🔥 ${streak}`} />
          <Stat label="Marks this week" value={`${weekMarks}`} />
        </div>
        <p className="mt-4 text-sm font-bold text-slate-600">Skip reasons (7 days)</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {Object.keys(skips).length === 0 && <span className="text-sm text-slate-500">No skips. Nice.</span>}
          {Object.entries(skips).map(([r, n]) => (
            <Chip key={r} tone="amber">
              {r.replace(/_/g, ' ')} · {n}
            </Chip>
          ))}
        </div>
        <p className="mt-4 text-xs text-slate-500">Streak rule: all Q1–Q4 done (incl. morning grace). Rest days freeze it. Misses break it.</p>
      </section>

      <Accuracy items={all} />

      {/* Telegram */}
      <TelegramSettings />

      <Sheet open={!!markId} onClose={() => setMarkId(null)} title="Mark answer">
        {markId && <MarkSheet id={markId} onClose={() => setMarkId(null)} />}
      </Sheet>
    </AppShell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-slate-50 p-3">
      <p className="text-xs font-bold uppercase text-slate-500">{label}</p>
      <p className="text-2xl font-black">{value}</p>
    </div>
  );
}

function Accuracy({ items }: { items: TestItem[] }) {
  const rows = chapterAccuracy(items).slice(0, 8);
  return (
    <section className="mt-6 rounded-3xl bg-white p-4 shadow">
      <h2 className="text-lg font-extrabold">Chapter accuracy</h2>
      {rows.length === 0 && <p className="mt-2 text-sm text-slate-500">Marks will appear here after you mark answers.</p>}
      <div className="mt-3 space-y-3">
        {rows.map((r) => (
          <div key={r.chapter}>
            <div className="flex justify-between text-sm font-semibold">
              <span className="truncate pr-2">{r.chapter}</span>
              <span>
                {r.score}/{r.max} · {r.pct}%
              </span>
            </div>
            <div className="mt-1 h-3 overflow-hidden rounded-full bg-slate-200">
              <div className={`h-full rounded-full ${r.pct >= 70 ? 'bg-emerald-500' : r.pct >= 40 ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${r.pct}%` }} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function TelegramSettings() {
  const [url, setUrl] = useState(getWebhook());
  return (
    <section className="mt-6 rounded-3xl bg-white p-4 shadow">
      <h2 className="text-lg font-extrabold">Telegram alerts (optional)</h2>
      <p className="mt-1 text-sm text-slate-500">Pings you when she uploads a photo or picks a skip reason. Paste your webhook URL (e.g. the telegram-notify Edge Function).</p>
      <input
        className="mt-3 w-full rounded-xl border-2 border-slate-300 px-3 py-2"
        placeholder="https://…/functions/v1/telegram-notify"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
      />
      <div className="mt-3 flex gap-2">
        <Btn size="sm" onClick={() => { setWebhook(url); toast('Saved'); }}>
          Save
        </Btn>
        <Btn size="sm" variant="outline" onClick={async () => { try { setWebhook(url); await testWebhook(); toast('Test sent ✓'); } catch (e) { toast(e instanceof Error ? e.message : 'Failed'); } }}>
          Send test
        </Btn>
      </div>
    </section>
  );
}

function SlotEditor({ date, slot, item, nowMs, onReview }: { date: string; slot: Slot; item?: TestItem; nowMs: number; onReview: (id: string) => void }) {
  const fromItem = (i?: TestItem) => ({
    subject: (i?.subject ?? 'Maths') as Subject,
    chapter: i?.chapter ?? '',
    prompt: i?.prompt ?? '',
    max_marks: (i?.max_marks ?? 2) as MarkTier,
    tag: (i?.tag ?? 'none') as TagKind,
    tag_ref: i?.tag_ref ?? '',
  });
  const [f, setF] = useState(() => fromItem(item));
  useEffect(() => setF(fromItem(item)), [item?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    if (!f.prompt.trim() && !f.chapter.trim()) return toast('Add a chapter or question text first');
    await saveItem(date, slot, { ...f, chapter: f.chapter.trim(), prompt: f.prompt.trim(), tag_ref: f.tag === 'none' ? '' : f.tag_ref.trim() }, item?.id);
    toast(`${slot} saved`);
  };

  const st = item ? effectiveStatus(item, nowMs) : null;
  return (
    <details className="rounded-3xl bg-white p-4 shadow" open={!item || undefined}>
      <summary className="flex cursor-pointer items-center justify-between gap-2 list-none">
        <span className="flex items-center gap-2">
          <span className="text-lg font-black">{slot}</span>
          {item && <MarksBadge max={item.max_marks} />}
        </span>
        {st ? <StatusPill status={st} /> : <Chip>Not set</Chip>}
      </summary>
      <div className="mt-4 grid gap-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm font-bold">
            Subject
            <select className="mt-1 w-full rounded-xl border-2 border-slate-300 px-3 py-2" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value as Subject })}>
              {SUBJECTS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="text-sm font-bold">
            Mark weight
            <div className="mt-1 grid grid-cols-3 gap-1">
              {TIERS.map((t) => (
                <button key={t} type="button" onClick={() => setF({ ...f, max_marks: t })} className={`min-h-[44px] rounded-xl text-sm font-black ${f.max_marks === t ? 'bg-indigo-600 text-white' : 'bg-slate-100'}`}>
                  {t}M
                </button>
              ))}
            </div>
          </label>
        </div>
        <label className="text-sm font-bold">
          Chapter / exercise
          <input className="mt-1 w-full rounded-xl border-2 border-slate-300 px-3 py-2" placeholder="e.g. Geometry · Ex 6.2" value={f.chapter} onChange={(e) => setF({ ...f, chapter: e.target.value })} />
        </label>
        <label className="text-sm font-bold">
          Question text
          <textarea rows={3} className="mt-1 w-full rounded-xl border-2 border-slate-300 px-3 py-2" placeholder="Q.28: Prove that…" value={f.prompt} onChange={(e) => setF({ ...f, prompt: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm font-bold">
            Tag
            <select className="mt-1 w-full rounded-xl border-2 border-slate-300 px-3 py-2" value={f.tag} onChange={(e) => setF({ ...f, tag: e.target.value as TagKind })}>
              {TAG_KINDS.map((t) => (
                <option key={t} value={t}>
                  {t === 'none' ? 'No tag' : TAG_LABEL[t]}
                </option>
              ))}
            </select>
          </label>
          {f.tag !== 'none' && (
            <label className="text-sm font-bold">
              Ref (Q.28 …)
              <input className="mt-1 w-full rounded-xl border-2 border-slate-300 px-3 py-2" placeholder="Q.28" value={f.tag_ref} onChange={(e) => setF({ ...f, tag_ref: e.target.value })} />
            </label>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Btn onClick={save}>{item ? 'Save changes' : 'Create task'}</Btn>
          {item?.submitted_at && (
            <Btn variant="outline" onClick={() => onReview(item.id)}>
              Review answer
            </Btn>
          )}
          {item && (
            <Btn variant="danger" onClick={async () => { await deleteItem(item.id); toast(`${slot} deleted`); }}>
              Delete
            </Btn>
          )}
        </div>
        {item && item.reactions && <p className="text-sm text-slate-500">Last reaction: {item.reactions}</p>}
        {item && item.skip_reason && <p className="text-sm text-slate-500">Skip reason: {reasonOf(item).replace(/_/g, ' ')}</p>}
      </div>
    </details>
  );
}

function MarkSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const item = useLiveQuery(() => db.test_items.get(id), [id]) as TestItem | undefined;
  const photo = usePhotoSrc(id, item?.photo_path);
  const [score, setScore] = useState<number | null>(null);
  const [chips, setChips] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [reaction, setReaction] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (item && !loaded) {
      setScore(item.score);
      setChips(item.feedback ?? []);
      setComment(item.comment ?? '');
      setReaction(item.reactions ?? '');
      setLoaded(true);
    }
  }, [item, loaded]);

  if (!item) return null;
  const max = item.max_marks;
  const toggle = (c: string) => setChips((cs) => (cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c]));

  const submit = async (mode: 'approve' | 'redo') => {
    if (mode === 'approve' && score === null) return toast('Enter marks first');
    await markItem(id, { score, feedback: chips, comment: comment.trim(), reactions: reaction, approved: mode === 'approve', redo: mode === 'redo' });
    toast(mode === 'approve' ? 'Approved ✓' : 'Sent back for redo');
    onClose();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-slate-50 p-3">
        <p className="text-sm font-bold text-slate-500">
          {item.slot} · {item.subject} {item.chapter && `· ${item.chapter}`}
        </p>
        <p className="mt-1 text-base">{item.prompt}</p>
        <div className="mt-2 flex gap-2">
          <MarksBadge max={max} />
          {item.tag !== 'none' && <Chip tone="indigo">{TAG_LABEL[item.tag]} {item.tag_ref}</Chip>}
        </div>
      </div>

      <PhotoViewer src={photo} />

      <div>
        <p className="mb-2 font-bold">
          Score <span className="text-slate-500">(max {max})</span>
        </p>
        <div className="flex items-center gap-3">
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={max}
            value={score ?? ''}
            onChange={(e) => setScore(e.target.value === '' ? null : Math.max(0, Math.min(max, Math.round(Number(e.target.value)))))}
            className="h-14 w-28 rounded-2xl border-2 border-slate-300 text-center text-2xl font-black"
          />
          <span className="text-xl font-bold text-slate-500">/ {max}</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {Array.from({ length: max + 1 }, (_, k) => max - k).map((n) => (
            <button key={n} onClick={() => setScore(n)} className={`min-h-[48px] min-w-[56px] rounded-xl px-3 font-black ${score === n ? 'bg-emerald-600 text-white' : 'bg-slate-100'}`}>
              {n}/{max}
            </button>
          ))}
        </div>
      </div>

      <div>
        <p className="mb-2 font-bold">Quick feedback</p>
        <div className="flex flex-wrap gap-2">
          {[...PRAISE_CHIPS, ...SLIP_CHIPS].map((c) => {
            const on = chips.includes(c);
            const praise = PRAISE_CHIPS.includes(c);
            return (
              <button key={c} onClick={() => toggle(c)} className={`min-h-[40px] rounded-full border-2 px-3 text-sm font-bold ${on ? (praise ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-rose-600 bg-rose-600 text-white') : 'border-slate-300 bg-white'}`}>
                {c}
              </button>
            );
          })}
        </div>
      </div>

      <textarea rows={2} placeholder="Custom comment (optional)" value={comment} onChange={(e) => setComment(e.target.value)} className="w-full rounded-2xl border-2 border-slate-300 px-3 py-2" />

      <div className="flex gap-2">
        {REACTIONS.map((r) => (
          <button key={r} onClick={() => setReaction(reaction === r ? '' : r)} className={`h-12 w-12 rounded-full text-2xl ${reaction === r ? 'bg-amber-200 ring-2 ring-amber-500' : 'bg-slate-100'}`}>
            {r}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Btn size="lg" variant="danger" onClick={() => void submit('redo')}>
          Send to Redo
        </Btn>
        <Btn size="lg" variant="success" onClick={() => void submit('approve')}>
          Acknowledge & Approve
        </Btn>
      </div>
    </div>
  );
}
