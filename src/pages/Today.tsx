import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { computeStreak, effectiveStatus, isUploadable, reasonOf } from '../lib/status';
import { fmtDateIST, fmtTimeIST, todayIST } from '../lib/time';
import { addPages, autoCarryForward, createRequest, skipItem, submitPhotos, togglePractice, undoSkip } from '../lib/data';
import { computeTrophies, deltaLabel, POINTS } from '../lib/trophies';
import { quoteOfDay } from '../lib/quotes';
import { compressImage } from '../lib/image';
import { useAllData, useNow, usePhotoSrcs } from '../hooks';
import { AppShell, Btn, Chip, MarksBadge, Sheet, STATUS_BORDER, StatusPill, StreakChip, TAG_LABEL, TrophyChip, toast } from '../components/ui';
import { BONUS_SLOTS, MAIN_SLOTS, REQUEST_KINDS, SKIP_REASONS, type ItemStatus, type RequestKind, type SkipReason, type TestItem } from '../lib/types';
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
const REQUEST_LABEL: Record<RequestKind, string> = {
  question: '❓ Doubt',
  request: '🙏 Request',
  doubt: '🤔 Revision help',
  help: '🆘 Help',
};

export default function Today() {
  const { tr, lang } = useI18n();
  const { me } = useAuth();
  const now = useNow();
  const today = todayIST(new Date(now));
  const ta = lang === 'ta';

  const day = useLiveQuery(() => db.day_plans.get(today), [today]) as DayPlan | undefined;
  const items = useLiveQuery(() => db.test_items.where('date').equals(today).filter((i) => !i.deleted).toArray(), [today], []) as TestItem[];
  const practice = useLiveQuery(() => db.pyq_questions.where('practice_date').equals(today).filter((q) => !q.deleted).toArray(), [today], []);
  const { days, items: allItems, mistakes, requests } = useAllData();
  const streak = computeStreak(today, days, allItems, now);
  const trophies = computeTrophies(allItems, days, mistakes, streak, now);
  const quote = quoteOfDay(today);
  const myRequests = requests.filter((r) => r.author === 'sister').sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
  const unreadReplies = myRequests.filter((r) => r.reply && !r.resolved).length;

  const dayType = day?.day_type ?? 'normal';
  const bySlot = new Map(items.map((i) => [i.slot, i]));

  const fileRef = useRef<HTMLInputElement>(null);
  const [target, setTarget] = useState<TestItem | null>(null);
  const [appendMode, setAppendMode] = useState(false);
  const [skipTarget, setSkipTarget] = useState<TestItem | null>(null);
  const [busy, setBusy] = useState(false);
  const [viewPages, setViewPages] = useState<TestItem | null>(null);
  const [askOpen, setAskOpen] = useState(false);
  const [askText, setAskText] = useState('');
  const [askKind, setAskKind] = useState<RequestKind>('question');
  const [carriedFrom, setCarriedFrom] = useState<string | null>(null);

  /* If the mentor was busy and never set today's tasks, yesterday's plan is inherited. */
  useEffect(() => {
    let alive = true;
    void autoCarryForward(today).then((from) => {
      if (alive && from) {
        setCarriedFrom(from);
        toast(ta ? `நேற்றைய திட்டம் இன்றைக்கு வந்தது` : `Today's plan copied from ${from}`);
      }
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today]);

  async function onFiles(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length || !target) return;
    setBusy(true);
    try {
      // pages of one answer, in the order they were picked
      const blobs = await Promise.all(files.slice(0, 10).map((f) => compressImage(f, 1400, 0.8)));
      if (appendMode) await addPages(target.id, blobs, me?.name || 'Sister');
      else await submitPhotos(target.id, blobs, me?.name || 'Sister');
      toast(blobs.length > 1 ? `${blobs.length} ${ta ? 'பக்கங்கள் சேமிக்கப்பட்டன' : 'pages saved'} ✓` : tr.saved);
    } catch {
      toast(ta ? 'புகைப்படம் சேமிக்க முடியவில்லை. மீண்டும் முயற்சி செய்.' : 'Could not save that photo. Try again.');
    } finally {
      setBusy(false);
      setTarget(null);
      setAppendMode(false);
    }
  }

  async function pickSkip(reason: SkipReason) {
    if (!skipTarget) return;
    await skipItem(skipTarget.id, reason);
    setSkipTarget(null);
    toast(`${tr[REASON_KEY[reason]]} ✓`);
  }

  const snap = (item: TestItem, append = false) => {
    setTarget(item);
    setAppendMode(append);
    fileRef.current?.click();
  };

  async function sendAsk() {
    if (!askText.trim()) return toast(ta ? 'ஏதாவது எழுது' : 'Type something first');
    await createRequest(askText, askKind);
    setAskText('');
    setAskOpen(false);
    toast(ta ? 'மென்டருக்கு அனுப்பப்பட்டது ✓' : 'Sent to mentor ✓');
  }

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
      onView={(it) => setViewPages(it)}
    />
  );

  return (
    <AppShell
      title={tr.today}
      role="sister"
      right={
        <div className="flex items-center gap-1.5">
          <TrophyChip points={trophies.total} level={trophies.level.emoji} />
          <StreakChip days={streak} />
        </div>
      }
    >
      <input ref={fileRef} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={onFiles} />

      {/* Motivation — a fresh one-line quote every morning, Tamil + English */}
      <section className="rounded-3xl bg-gradient-to-br from-amber-400 via-orange-400 to-rose-400 p-5 text-white shadow-lg">
        <p className="text-xs font-black uppercase tracking-widest opacity-90">
          {ta ? 'இன்றைய ஊக்கம்' : 'Today’s motivation'}
        </p>
        <p className={`mt-2 font-black leading-snug ${ta ? 'text-2xl' : 'text-xl'}`}>“{ta ? quote.ta : quote.en}”</p>
        <p className={`mt-2 font-semibold opacity-90 ${ta ? 'text-sm' : 'text-sm'}`}>{ta ? quote.en : quote.ta}</p>
      </section>

      <section className="mt-4 rounded-3xl bg-gradient-to-br from-indigo-600 to-violet-600 p-5 text-white shadow-lg">
        <p className="text-2xl font-extrabold">
          {tr.hi}, {me?.name} 👋
        </p>
        <p className="text-sm font-semibold opacity-90">{fmtDateIST(today)} · IST</p>
        <div className="mt-3 flex items-end gap-4">
          <p className="text-4xl font-black">
            🔥 {streak} <span className="text-lg font-bold">{tr.streak}</span>
          </p>
          <p className="text-4xl font-black">
            🏆 {trophies.total} <span className="text-lg font-bold">pts</span>
          </p>
        </div>
        {trophies.next && (
          <div className="mt-3">
            <div className="flex items-center justify-between text-xs font-bold opacity-90">
              <span>
                {trophies.level.emoji} {trophies.level.name}
              </span>
              <span>
                {trophies.next.emoji} {trophies.next.name} · {Math.max(0, trophies.next.at - trophies.total)} pts
              </span>
            </div>
            <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-white/25">
              <div className="h-full rounded-full bg-white" style={{ width: `${Math.round(trophies.progress * 100)}%` }} />
            </div>
          </div>
        )}
        {dayType === 'rest_day' && <p className="mt-2 text-sm font-semibold opacity-90">{tr.streakFrozen}</p>}
      </section>

      {/* Points by subject + this week's deductions */}
      <section className="mt-4 rounded-3xl bg-white p-4 shadow">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold">{ta ? '🏆 கோப்பை புள்ளிகள்' : '🏆 Trophy points'}</h2>
          {trophies.penalty < 0 && <Chip tone="red">{trophies.penalty} pts</Chip>}
        </div>
        <div className="mt-3 grid grid-cols-5 gap-1.5">
          {trophies.bySubject.map((s) => (
            <div key={s.subject} className="rounded-2xl bg-slate-50 p-2 text-center">
              <p className="truncate text-[10px] font-bold uppercase text-slate-500">{s.subject.split(' ')[0]}</p>
              <p className={`text-base font-black ${s.points < 0 ? 'text-rose-600' : 'text-slate-800'}`}>{s.points}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs font-semibold text-slate-500">
          +{POINTS.perMark}/mark · +{POINTS.fullMarks} full marks · {POINTS.missed} pts if a day is missed
        </p>
      </section>

      {dayType === 'rest_day' ? (
        <section className="mt-5 rounded-3xl bg-sky-100 p-6 text-center shadow">
          <p className="text-3xl font-black text-sky-900">{tr.restTitle}</p>
          <p className="mt-2 text-lg text-sky-900">{tr.restBody}</p>
        </section>
      ) : (
        <div className="mt-5 grid gap-5">{MAIN_SLOTS.map(renderCard)}</div>
      )}

      {carriedFrom && dayType !== 'rest_day' && (
        <p className="mt-3 rounded-2xl bg-indigo-50 p-3 text-sm font-semibold text-indigo-900">
          🔁 {ta ? `${carriedFrom} தேதியின் திட்டம் தானாக இன்றைக்கு வந்தது.` : `No plan was set for today, so ${carriedFrom}'s tasks were carried forward automatically.`}
        </p>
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

      {/* Ask the mentor */}
      <section className="mt-8 rounded-3xl bg-white p-4 shadow">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold">{ta ? '🙋 மென்டரிடம் கேள்' : '🙋 Ask your mentor'}</h2>
          {unreadReplies > 0 && <Chip tone="green">{unreadReplies} {ta ? 'பதில்' : 'replies'}</Chip>}
        </div>
        <p className="mt-1 text-sm text-slate-500">
          {ta ? 'சந்தேகம், உதவி, அல்லது ஒரு வேண்டுகோள் — மென்டருக்கு உடனே தெரியும்.' : 'A doubt, a request or a question — your mentor sees it straight away.'}
        </p>
        <Btn className="mt-3 w-full" size="lg" onClick={() => setAskOpen(true)}>
          ✍️ {ta ? 'புதிய குறிப்பு அனுப்பு' : 'Send a note'}
        </Btn>

        {myRequests.length > 0 && (
          <div className="mt-4 grid gap-2">
            {myRequests.slice(0, 4).map((r) => (
              <div key={r.id} className="rounded-2xl bg-slate-50 p-3">
                <p className="text-sm font-bold">
                  {REQUEST_LABEL[r.kind]} · {fmtTimeIST(r.updated_at)}
                </p>
                <p className="mt-1 text-base">{r.body}</p>
                {r.reply ? (
                  <p className="mt-2 rounded-xl bg-emerald-100 p-2 text-sm font-semibold text-emerald-900">🧑‍🏫 {r.reply}</p>
                ) : (
                  <p className="mt-1 text-xs font-semibold text-slate-500">{ta ? 'மென்டர் இன்னும் பார்க்கவில்லை' : 'Waiting for mentor…'}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <Sheet open={askOpen} onClose={() => setAskOpen(false)} title={ta ? 'மென்டருக்கு குறிப்பு' : 'Note to mentor'}>
        <div className="grid grid-cols-2 gap-2">
          {REQUEST_KINDS.map((k) => (
            <button
              key={k}
              onClick={() => setAskKind(k)}
              className={`min-h-[48px] rounded-2xl border-2 text-sm font-bold ${askKind === k ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200'}`}
            >
              {REQUEST_LABEL[k]}
            </button>
          ))}
        </div>
        <textarea
          rows={4}
          value={askText}
          onChange={(e) => setAskText(e.target.value)}
          placeholder={ta ? 'எ.கா. Ex 6.2 Q.28 புரியவில்லை, ஒரு முறை விளக்க முடியுமா?' : 'e.g. Ex 6.2 Q.28 is not clear — can you explain once?'}
          className="mt-3 w-full rounded-2xl border-2 border-slate-300 px-3 py-2 text-lg"
        />
        <Btn size="lg" className="mt-3 w-full" onClick={() => void sendAsk()}>
          {ta ? 'அனுப்பு' : 'Send to mentor'}
        </Btn>
      </Sheet>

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
                <span className="block text-sm font-bold text-rose-700">{POINTS.missed} pts</span>
              </span>
            </button>
          ))}
        </div>
        <Btn variant="ghost" className="mt-4 w-full" onClick={() => setSkipTarget(null)}>
          {tr.cancel}
        </Btn>
      </Sheet>

      <PageSheet item={viewPages} onClose={() => setViewPages(null)} onAdd={(it) => { setViewPages(null); snap(it, true); }} />
    </AppShell>
  );
}

function PageSheet({ item, onClose, onAdd }: { item: TestItem | null; onClose: () => void; onAdd: (i: TestItem) => void }) {
  const pages = usePhotoSrcs(item?.id, item?.photo_paths ?? []);
  const [zoomSrc, setZoomSrc] = useState<string | null>(null);
  if (!item) return null;
  return (
    <Sheet open onClose={onClose} title={`${item.slot} · ${pages.length} ${pages.length === 1 ? 'page' : 'pages'}`}>
      <div className="grid gap-3">
        {pages.map((src, i) => (
          <button key={src} onClick={() => setZoomSrc(src)} className="overflow-hidden rounded-2xl bg-slate-100">
            <img src={src} alt={`page ${i + 1}`} className="max-h-72 w-full object-contain" />
            <span className="block bg-slate-900/70 py-1 text-center text-xs font-bold text-white">Page {i + 1} — tap to zoom</span>
          </button>
        ))}
        {pages.length === 0 && <p className="text-slate-500">No pages yet.</p>}
      </div>
      <Btn className="mt-4 w-full" variant="outline" size="lg" onClick={() => onAdd(item)}>
        ➕ Add another page
      </Btn>
      <Sheet open={!!zoomSrc} onClose={() => setZoomSrc(null)} title="Page">
        {zoomSrc && <img src={zoomSrc} alt="page" className="w-full rounded-2xl" />}
      </Sheet>
    </Sheet>
  );
}

interface CardProps {
  slot: string;
  item?: TestItem;
  nowMs: number;
  busy: boolean;
  onSnap: (i: TestItem, append?: boolean) => void;
  onSkip: (i: TestItem) => void;
  onUndo: (i: TestItem) => void;
  onView: (i: TestItem) => void;
}

function TaskCard({ slot, item, nowMs, busy, onSnap, onSkip, onUndo, onView }: CardProps) {
  const { tr, lang } = useI18n();
  const ta = lang === 'ta';
  const pages = usePhotoSrcs(item?.id, item?.photo_paths ?? []);

  if (!item) {
    return (
      <div className="rounded-3xl border-2 border-dashed border-slate-300 bg-white/60 p-5 text-lg font-semibold text-slate-500">
        {slot} · {tr.notAssigned}
      </div>
    );
  }

  const st: ItemStatus = effectiveStatus(item, nowMs);
  const canSnap = isUploadable(st);
  const canAddPage = !!item.submitted_at;
  const canSkip = !item.submitted_at && (st === 'pending' || (st === 'until_8am' && !item.skip_reason));
  const canUndo = st === 'until_8am' && !!item.skip_reason;
  const hasScore = typeof item.score === 'number';
  const reasonLabel = st === 'skipped' ? tr[REASON_KEY[reasonOf(item) as SkipReason] ?? 'rMissed'] : null;
  const delta = deltaLabel(item, nowMs);

  return (
    <article className={`rounded-3xl border-l-[10px] bg-white p-5 shadow-md ${STATUS_BORDER[st]}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-black uppercase tracking-wide text-slate-500">
            {item.slot} · {item.subject}
          </p>
          <div className="mt-1 flex items-center gap-2">
            <MarksBadge max={item.max_marks} />
            {delta && <span className={`rounded-full px-2 py-0.5 text-xs font-black ${delta.startsWith('-') ? 'bg-rose-100 text-rose-800' : 'bg-emerald-100 text-emerald-800'}`}>{delta}</span>}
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
      {st === 'skipped' && reasonLabel && (
        <p className="mt-3 rounded-2xl bg-zinc-100 p-3 font-semibold text-zinc-700">
          {reasonLabel} · <span className="text-rose-700">{POINTS.missed} pts</span>
        </p>
      )}

      {item.submitted_at && (st === 'done' || st === 'done_morning_grace') && (
        <div className="mt-4 rounded-2xl bg-emerald-50 p-4">
          {hasScore ? (
            <p className="text-3xl font-black text-emerald-800">
              {item.score} / {item.max_marks} <span className="text-lg font-bold">{tr.marks}</span>
            </p>
          ) : (
            <p className="font-semibold text-emerald-800">{ta ? 'பதிவேற்றப்பட்டது. மதிப்பெண்ணுக்காக காத்திருக்கிறது…' : 'Uploaded. Waiting for mentor marks…'}</p>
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
          {item.comment && (
            <p className="mt-3 text-base">
              <span className="font-bold">{tr.feedback}: </span>
              {item.comment}
            </p>
          )}
          {item.reactions && <p className="mt-2 text-3xl">{item.reactions}</p>}
        </div>
      )}

      {pages.length > 0 && (
        <div className="mt-4">
          <button onClick={() => onView(item)} className="flex w-full items-center gap-2 overflow-x-auto">
            {pages.slice(0, 4).map((src, i) => (
              <img key={src} src={src} alt={`page ${i + 1}`} className="h-24 w-20 shrink-0 rounded-xl object-cover" />
            ))}
            <span className="shrink-0 rounded-xl bg-slate-100 px-3 py-2 text-sm font-bold text-slate-700">
              {pages.length} {pages.length === 1 ? 'page' : 'pages'} →
            </span>
          </button>
        </div>
      )}

      {(canSnap || canSkip || canUndo || canAddPage) && (
        <div className="mt-5 grid gap-3">
          {canSnap && (
            <Btn size="lg" variant="success" disabled={busy} onClick={() => onSnap(item)}>
              📸 {busy ? tr.saving : ta ? 'படம் எடு (பல பக்கங்கள்)' : 'Snap answer (multi-page)'}
            </Btn>
          )}
          {canAddPage && (
            <Btn variant="outline" disabled={busy} onClick={() => onSnap(item, true)}>
              ➕ {ta ? 'இன்னொரு பக்கம் சேர்' : 'Add another page'}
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
