import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { assignPyqToSlot, deletePdf, deletePyq, openPdf, savePdfImport, savePyq, togglePractice } from '../lib/data';
import { splitQuestions } from '../lib/pdf-lite';
import { todayIST } from '../lib/time';
import { useNow } from '../hooks';
import { AppShell, Btn, Chip, Sheet, toast } from '../components/ui';
import { EXAM_TAGS, MAIN_SLOTS, SUBJECTS, TIERS, type MarkTier, type OfflinePdf, type PyqQuestion, type Slot, type Subject } from '../lib/types';

const TIER_INFO: Record<MarkTier, string> = { 2: 'Short answers', 5: 'Paragraph answers', 8: 'Graph · Geometry · Maps' };

export default function PyqBank() {
  const { me } = useAuth();
  const { tr } = useI18n();
  const now = useNow();
  const today = todayIST(new Date(now));
  const isMentor = me?.role === 'mentor';

  const [tier, setTier] = useState<MarkTier>(2);
  const [subject, setSubject] = useState<string>('All');
  const [exam, setExam] = useState<string>('All');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<PyqQuestion | 'new' | null>(null);
  const [importing, setImporting] = useState(false);
  const [storage, setStorage] = useState<{ used: number; quota: number } | null>(null);

  const questions = useLiveQuery(() => db.pyq_questions.filter((x) => !x.deleted).toArray(), [], [] as PyqQuestion[]);
  const pdfs = useLiveQuery(() => db.offline_pdfs.filter((x) => !x.deleted).toArray(), [], [] as OfflinePdf[]);

  useEffect(() => {
    void navigator.storage?.estimate?.().then((e) => setStorage({ used: e.usage ?? 0, quota: e.quota ?? 0 }));
  }, [questions.length]);

  const exams = ['All', ...new Set(questions.map((x) => x.exam_tag))];
  const list = questions
    .filter(
      (x) =>
        x.tier === tier &&
        (subject === 'All' || x.subject === subject) &&
        (exam === 'All' || x.exam_tag === exam) &&
        (!q || `${x.text} ${x.chapter}`.toLowerCase().includes(q.toLowerCase())),
    )
    .sort((a, b) => b.year - a.year || a.subject.localeCompare(b.subject));
  const count = (t: MarkTier) => questions.filter((x) => x.tier === t).length;

  return (
    <AppShell title={tr.pyq} role={me?.role ?? 'sister'} right={isMentor ? <Btn size="sm" onClick={() => setImporting(true)}>+ Add / Import</Btn> : undefined}>
      {/* Offline status */}
      <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-emerald-600 px-3 py-1 text-sm font-black text-white">✓ Saved Offline</span>
          <span className="text-sm font-semibold text-emerald-900">Opens without mobile data.</span>
        </div>
        <p className="mt-2 text-sm text-emerald-900">
          {questions.length} questions · {pdfs.length} PDFs on this phone
          {storage && storage.quota > 0 && (
            <>
              {' · '}
              {(storage.used / 1048576).toFixed(1)} MB used of {(storage.quota / 1073741824).toFixed(1)} GB available
            </>
          )}
        </p>
        {storage && storage.quota > 0 && (
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-emerald-200">
            <div className="h-full bg-emerald-600" style={{ width: `${Math.min(100, (storage.used / storage.quota) * 100).toFixed(2)}%` }} />
          </div>
        )}
      </div>

      {/* Tier tabs */}
      <div className="mt-4 grid grid-cols-3 gap-2">
        {TIERS.map((t) => (
          <button key={t} onClick={() => setTier(t)} className={`min-h-[64px] rounded-2xl px-2 text-center ${tier === t ? 'bg-indigo-600 text-white shadow-lg' : 'bg-white shadow-sm'}`}>
            <span className="block text-xl font-black">{t} Marks</span>
            <span className={`block text-xs font-semibold ${tier === t ? 'text-indigo-100' : 'text-slate-500'}`}>
              {count(t)} · {TIER_INFO[t]}
            </span>
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="mt-4 space-y-3">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {['All', ...SUBJECTS].map((s) => (
            <button key={s} onClick={() => setSubject(s)} className={`min-h-[40px] shrink-0 rounded-full px-4 text-sm font-bold ${subject === s ? 'bg-slate-900 text-white' : 'bg-white shadow-sm'}`}>
              {s}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <select value={exam} onChange={(e) => setExam(e.target.value)} className="min-h-[44px] rounded-xl border-2 border-slate-300 bg-white px-3">
            {exams.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} className="min-h-[44px] rounded-xl border-2 border-slate-300 px-3" />
        </div>
      </div>

      {/* PDFs */}
      {pdfs.length > 0 && (
        <section className="mt-4">
          <h2 className="mb-2 text-sm font-black uppercase tracking-wide text-slate-500">Original papers (PDF)</h2>
          <div className="grid gap-2">
            {pdfs.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 rounded-2xl bg-white p-3 shadow-sm">
                <button className="min-w-0 text-left" onClick={async () => { if (!(await openPdf(p))) toast('Connect once to download this PDF to the phone'); }}>
                  <span className="block truncate font-bold">📄 {p.name}</span>
                  <span className="text-xs text-slate-500">
                    {p.year} · {p.exam_tag} · {p.tier}M · {(p.size / 1024).toFixed(0)} KB
                  </span>
                </button>
                {isMentor && (
                  <Btn size="sm" variant="ghost" onClick={async () => { await deletePdf(p); toast('PDF removed'); }}>
                    Delete
                  </Btn>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Cards */}
      <div className="mt-4 grid gap-4">
        {list.length === 0 && <p className="rounded-2xl bg-white p-5 text-center text-slate-500">No questions match these filters.</p>}
        {list.map((x) => {
          const pdf = pdfs.find((p) => p.id === x.pdf_id);
          const practicing = x.practice_date === today;
          return (
            <article key={x.id} className="rounded-3xl bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Chip tone="indigo">{x.subject}</Chip>
                <span className="text-xs font-bold text-slate-500">
                  {x.year} · {x.exam_tag}
                </span>
                <span className="ml-auto rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-black text-emerald-800">✓ Saved Offline</span>
              </div>
              {x.chapter && <p className="mt-2 text-sm font-bold text-slate-600">{x.chapter}</p>}
              <p className="mt-1 whitespace-pre-wrap text-lg leading-relaxed">{x.text}</p>
              {pdf && <p className="mt-1 text-xs text-slate-500">From: {pdf.name}</p>}

              <div className="mt-4 flex flex-wrap gap-2">
                <Btn size="sm" variant={practicing ? 'warn' : 'outline'} onClick={() => void togglePractice(x.id)}>
                  {practicing ? '⭐ Practice Today' : '☆ Practice Today'}
                </Btn>
                {isMentor && (
                  <>
                    {MAIN_SLOTS.map((s) => (
                      <Btn
                        key={s}
                        size="sm"
                        variant="primary"
                        onClick={async () => {
                          await assignPyqToSlot(x, s as Slot, today);
                          toast(`Assigned to ${s} for today`);
                        }}
                      >
                        Assign to {s}
                      </Btn>
                    ))}
                    <Btn size="sm" variant="ghost" onClick={() => setEditing(x)}>
                      Edit
                    </Btn>
                    <Btn size="sm" variant="ghost" onClick={async () => { await deletePyq(x.id); toast('Question deleted'); }}>
                      Delete
                    </Btn>
                  </>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {isMentor && (
        <Btn size="lg" variant="outline" className="mt-6 w-full" onClick={() => setEditing('new')}>
          + Add question manually
        </Btn>
      )}

      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'New question' : 'Edit question'}>
        {editing && <QuestionForm initial={editing === 'new' ? null : editing} tierDefault={tier} onDone={() => setEditing(null)} />}
      </Sheet>

      <Sheet open={importing} onClose={() => setImporting(false)} title="Import PYQ">
        {importing && <ImportPanel onDone={() => setImporting(false)} />}
      </Sheet>
    </AppShell>
  );
}

function QuestionForm({ initial, tierDefault, onDone }: { initial: PyqQuestion | null; tierDefault: MarkTier; onDone: () => void }) {
  const [f, setF] = useState({
    subject: (initial?.subject ?? 'Maths') as Subject,
    tier: (initial?.tier ?? tierDefault) as MarkTier,
    year: initial?.year ?? new Date().getFullYear() - 1,
    exam_tag: initial?.exam_tag ?? 'Public Exam',
    chapter: initial?.chapter ?? '',
    text: initial?.text ?? '',
  });
  const save = async () => {
    if (!f.text.trim()) return toast('Question text is required');
    await savePyq({ ...(initial ?? {}), ...f, text: f.text.trim(), chapter: f.chapter.trim(), id: initial?.id, subject: f.subject, tier: f.tier } as any);
    toast('Saved');
    onDone();
  };
  return (
    <div className="space-y-3">
      <MetaFields value={f} onChange={(v) => setF({ ...f, ...v })} />
      <textarea rows={5} placeholder="Question text" className="w-full rounded-2xl border-2 border-slate-300 px-3 py-2" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} />
      <Btn size="lg" className="w-full" onClick={save}>
        Save question
      </Btn>
    </div>
  );
}

function MetaFields({
  value,
  onChange,
}: {
  value: { subject: Subject; tier: MarkTier; year: number; exam_tag: string; chapter: string };
  onChange: (v: Partial<typeof value>) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <label className="text-sm font-bold">
        Subject
        <select className="mt-1 w-full rounded-xl border-2 border-slate-300 px-3 py-2" value={value.subject} onChange={(e) => onChange({ subject: e.target.value as Subject })}>
          {SUBJECTS.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label className="text-sm font-bold">
        Mark tier
        <select className="mt-1 w-full rounded-xl border-2 border-slate-300 px-3 py-2" value={value.tier} onChange={(e) => onChange({ tier: Number(e.target.value) as MarkTier })}>
          {TIERS.map((t) => (
            <option key={t} value={t}>
              {t} Marks
            </option>
          ))}
        </select>
      </label>
      <label className="text-sm font-bold">
        Year
        <input type="number" className="mt-1 w-full rounded-xl border-2 border-slate-300 px-3 py-2" value={value.year} onChange={(e) => onChange({ year: Number(e.target.value) })} />
      </label>
      <label className="text-sm font-bold">
        Exam
        <select className="mt-1 w-full rounded-xl border-2 border-slate-300 px-3 py-2" value={value.exam_tag} onChange={(e) => onChange({ exam_tag: e.target.value })}>
          {EXAM_TAGS.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <label className="col-span-2 text-sm font-bold">
        Chapter / topic
        <input className="mt-1 w-full rounded-xl border-2 border-slate-300 px-3 py-2" value={value.chapter} onChange={(e) => onChange({ chapter: e.target.value })} placeholder="e.g. Geometry" />
      </label>
    </div>
  );
}

function ImportPanel({ onDone }: { onDone: () => void }) {
  const [tab, setTab] = useState<'pdf' | 'paste' | 'manual'>('pdf');
  const [meta, setMeta] = useState({ subject: 'Maths' as Subject, tier: 2 as MarkTier, year: new Date().getFullYear() - 1, exam_tag: 'Public Exam', chapter: '' });
  const [name, setName] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const readPdf = async (f: File) => {
    setFile(f);
    setName(f.name.replace(/\.pdf$/i, ''));
    setBusy(true);
    try {
      const { extractPdfText } = await import('../lib/pdf'); // pdf.js is heavy: load it only when a PDF is imported
      const raw = await extractPdfText(f);
      const qs = splitQuestions(raw);
      setText(qs.join('\n'));
      if (!qs.length) toast('No text found. It may be a scanned PDF. Paste the text instead.');
    } catch {
      toast('Could not read this PDF');
    } finally {
      setBusy(false);
    }
  };

  const saveAll = async () => {
    const qs = text.split('\n').map((s) => s.trim()).filter(Boolean);
    if (!qs.length) return toast('Nothing to save');
    if (tab === 'pdf' && file) {
      await savePdfImport({ name: name || file.name, subject: meta.subject, exam_tag: meta.exam_tag, year: meta.year, tier: meta.tier }, file, qs, meta.chapter);
    } else {
      for (const t of qs) await savePyq({ subject: meta.subject, tier: meta.tier, text: t, exam_tag: meta.exam_tag, year: meta.year, chapter: meta.chapter, pdf_id: null });
    }
    toast(`Saved ${qs.length} questions offline`);
    onDone();
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2">
        {(['pdf', 'paste', 'manual'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`min-h-[44px] rounded-xl text-sm font-bold ${tab === t ? 'bg-indigo-600 text-white' : 'bg-slate-100'}`}>
            {t === 'pdf' ? 'Import PDF' : t === 'paste' ? 'Paste text' : 'Manual'}
          </button>
        ))}
      </div>

      {tab === 'manual' ? (
        <QuestionForm initial={null} tierDefault={2} onDone={onDone} />
      ) : (
        <>
          {tab === 'pdf' && (
            <label className="block rounded-2xl border-2 border-dashed border-indigo-300 bg-indigo-50 p-5 text-center font-bold text-indigo-800">
              {file ? `📄 ${file.name}` : 'Choose a TN SSLC question paper PDF'}
              <input type="file" accept="application/pdf" className="hidden" onChange={(e) => e.target.files?.[0] && void readPdf(e.target.files[0])} />
            </label>
          )}
          <MetaFields value={meta} onChange={(v) => setMeta({ ...meta, ...v })} />
          <div>
            <p className="mb-1 text-sm font-bold">Questions (one per line · edit before saving)</p>
            <textarea rows={8} className="w-full rounded-2xl border-2 border-slate-300 px-3 py-2 text-sm" value={text} onChange={(e) => setText(e.target.value)} placeholder={busy ? 'Reading PDF…' : 'Paste questions here. Numbered lines (1., 2., Q.28) are split automatically.'} />
          </div>
          <Btn size="lg" className="w-full" disabled={busy} onClick={() => {
            if (tab === 'paste') {
              const parts = splitQuestions(text);
              if (parts.length) setText(parts.join('\n'));
            }
            void saveAll();
          }}>
            Save offline {tab === 'pdf' && file ? '+ PDF' : ''}
          </Btn>
        </>
      )}
    </div>
  );
}
