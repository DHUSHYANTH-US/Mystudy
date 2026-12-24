import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { computeStreak, chapterAccuracy, marksInRange, weekGrid } from '../lib/status';
import { addDays, fmtDayShort, todayIST } from '../lib/time';
import { reviseMistake } from '../lib/data';
import { useAllData, useNow, usePhotoSrc } from '../hooks';
import { AppShell, Btn, Chip, StreakChip, toast } from '../components/ui';
import type { MistakeEntry, TestItem } from '../lib/types';

const STAGE_LABEL = ['1 day', '3 days', '7 days'];
const OUTCOME_CELL = {
  done: 'bg-emerald-100 text-emerald-900',
  rest: 'bg-sky-100 text-sky-900',
  open: 'bg-amber-100 text-amber-900',
  missed: 'bg-rose-100 text-rose-900',
  empty: 'bg-slate-100 text-slate-400',
} as const;
const OUTCOME_ICON = { done: '✅', rest: '🌿', open: '⏳', missed: '❌', empty: '·' } as const;

export default function Mistakes() {
  const { tr } = useI18n();
  const { me } = useAuth();
  const now = useNow();
  const today = todayIST(new Date(now));
  const entries = useLiveQuery(() => db.mistake_vault.filter((m) => !m.deleted).toArray(), [], [] as MistakeEntry[]);
  const { days, items } = useAllData();

  const streak = computeStreak(today, days, items, now);
  const grid = weekGrid(today, days, items, now);
  const weekMarks = marksInRange(items, addDays(today, -6), today);
  const todayPlan = days.find((d) => d.date === today);
  const frozen = todayPlan?.day_type === 'rest_day';

  const due = entries.filter((m) => !m.resolved && m.due_date <= today).sort((a, b) => (a.due_date < b.due_date ? -1 : 1));
  const upcoming = entries.filter((m) => !m.resolved && m.due_date > today).sort((a, b) => (a.due_date < b.due_date ? -1 : 1));
  const mastered = entries.filter((m) => m.resolved);
  const itemMap = new Map(items.map((i) => [i.id, i]));
  const acc = chapterAccuracy(items);

  return (
    <AppShell title={tr.mistakesTitle} role={me?.role ?? 'sister'} right={<StreakChip days={streak} />}>
      {/* Streak + marks */}
      <section className="grid grid-cols-2 gap-3">
        <div className="rounded-3xl bg-gradient-to-br from-orange-500 to-rose-500 p-4 text-white shadow">
          <p className="text-sm font-bold opacity-90">{tr.streak}</p>
          <p className="text-4xl font-black">🔥 {streak}</p>
          <p className="mt-1 text-xs opacity-90">{frozen ? tr.streakFrozen : 'Rest days freeze it · 8 AM grace keeps it'}</p>
        </div>
        <div className="rounded-3xl bg-white p-4 shadow">
          <p className="text-sm font-bold text-slate-500">{tr.marksWeek}</p>
          <p className="text-4xl font-black text-indigo-700">{weekMarks}</p>
          <p className="mt-1 text-xs text-slate-500">Last 7 days (IST)</p>
        </div>
      </section>

      <section className="mt-4 rounded-3xl bg-white p-4 shadow">
        <p className="text-sm font-black uppercase tracking-wide text-slate-500">{tr.weekGrid}</p>
        <div className="mt-2 grid grid-cols-7 gap-1.5">
          {grid.map((g) => (
            <div key={g.date} className={`flex flex-col items-center rounded-xl p-2 text-xs font-bold ${OUTCOME_CELL[g.outcome]}`}>
              <span>{fmtDayShort(g.date)}</span>
              <span className="text-lg">{OUTCOME_ICON[g.outcome]}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 1-3-7 revision queue */}
      <section className="mt-6">
        <h2 className="mb-2 text-xl font-black">🔁 {tr.dueToday} <span className="text-slate-500">({due.length})</span></h2>
        {due.length === 0 && <p className="rounded-2xl bg-white p-4 text-slate-500">{tr.none}</p>}
        <div className="grid gap-4">
          {due.map((m) => (
            <MistakeCard key={m.id} m={m} item={itemMap.get(m.item_id)} onRevise={async () => { await reviseMistake(m.id); toast(tr.revised); }} />
          ))}
        </div>
      </section>

      {upcoming.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-2 text-lg font-black text-slate-600">{tr.upcoming}</h2>
          <div className="grid gap-4">
            {upcoming.map((m) => (
              <MistakeCard key={m.id} m={m} item={itemMap.get(m.item_id)} />
            ))}
          </div>
        </section>
      )}

      {mastered.length > 0 && (
        <p className="mt-6 text-center text-sm font-bold text-emerald-700">✓ {mastered.length} {tr.mastered.toLowerCase()}</p>
      )}

      {/* Chapter accuracy */}
      <section className="mt-6 rounded-3xl bg-white p-4 shadow">
        <h2 className="text-lg font-black">{tr.accuracy}</h2>
        {acc.length === 0 && <p className="mt-2 text-sm text-slate-500">{tr.none}</p>}
        <div className="mt-3 space-y-3">
          {acc.map((r) => (
            <div key={r.chapter}>
              <div className="flex justify-between text-sm font-bold">
                <span className="truncate pr-2">{r.chapter}</span>
                <span>{r.pct}%</span>
              </div>
              <div className="mt-1 h-4 overflow-hidden rounded-full bg-slate-200">
                <div className={`h-full rounded-full ${r.pct >= 70 ? 'bg-emerald-500' : r.pct >= 40 ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${r.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>
    </AppShell>
  );
}

function MistakeCard({ m, item, onRevise }: { m: MistakeEntry; item?: TestItem; onRevise?: () => void }) {
  const photo = usePhotoSrc(m.item_id, item?.photo_path);
  return (
    <article className="rounded-3xl bg-white p-5 shadow-md">
      <div className="flex flex-wrap items-center gap-2">
        <Chip tone="indigo">{m.subject}</Chip>
        <Chip>{m.max_marks} Marks</Chip>
        {m.score !== null && <Chip tone={m.score === m.max_marks ? 'green' : 'red'}>{m.score}/{m.max_marks}</Chip>}
      </div>
      <p className="mt-2 text-sm font-bold text-slate-500">{m.chapter}</p>
      <p className="mt-1 text-lg leading-relaxed">{m.prompt}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {m.reasons.map((r) => (
          <Chip key={r} tone="red">
            {r}
          </Chip>
        ))}
      </div>
      {photo && <img src={photo} alt="Your answer" className="mt-3 max-h-56 w-full rounded-2xl bg-slate-100 object-contain" />}
      <div className="mt-3 flex items-center gap-2 text-xs font-bold">
        {['1 day', '3 days', '7 days'].map((label, i) => (
          <span key={label} className={`rounded-full px-2 py-1 ${i < m.stage ? 'bg-emerald-600 text-white' : i === m.stage && !m.resolved ? 'bg-amber-300 text-amber-950' : 'bg-slate-100 text-slate-500'}`}>
            {label} {i < m.stage ? '✓' : ''}
          </span>
        ))}
        <span className="ml-auto text-slate-500">
          {m.resolved ? 'Mastered' : `Due ${m.due_date}`}
        </span>
      </div>
      {onRevise && !m.resolved && (
        <Btn size="lg" variant="success" className="mt-4 w-full" onClick={onRevise}>
          Revised ✓ ({STAGE_LABEL[m.stage] ?? 'done'})
        </Btn>
      )}
    </article>
  );
}
