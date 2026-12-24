import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { useAuth } from '../lib/auth';
import { useI18n, type Lang } from '../lib/i18n';
import { resyncEverything, syncNow, useSyncStatus } from '../lib/sync';
import type { ItemStatus, Role } from '../lib/types';

/* ---------------- toast ---------------- */
export function toast(msg: string) {
  window.dispatchEvent(new CustomEvent('sslc:toast', { detail: msg }));
}

export function Toaster() {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const h = (e: Event) => {
      setMsg((e as CustomEvent<string>).detail);
      clearTimeout(t);
      t = setTimeout(() => setMsg(null), 2600);
    };
    window.addEventListener('sslc:toast', h);
    return () => {
      window.removeEventListener('sslc:toast', h);
      clearTimeout(t);
    };
  }, []);
  if (!msg) return null;
  return (
    <div role="status" className="fixed bottom-28 left-1/2 z-[70] -translate-x-1/2 rounded-full bg-slate-900 px-5 py-3 text-base font-semibold text-white shadow-xl">
      {msg}
    </div>
  );
}

/* ---------------- buttons & chips ---------------- */
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'success' | 'warn' | 'danger' | 'ghost' | 'outline';
  size?: 'lg' | 'md' | 'sm';
};

export function Btn({ variant = 'primary', size = 'md', className = '', ...rest }: BtnProps) {
  const v = {
    primary: 'bg-indigo-600 text-white hover:bg-indigo-700',
    success: 'bg-emerald-600 text-white hover:bg-emerald-700',
    warn: 'bg-amber-400 text-amber-950 hover:bg-amber-500',
    danger: 'bg-rose-600 text-white hover:bg-rose-700',
    ghost: 'bg-transparent text-slate-700 hover:bg-slate-100',
    outline: 'border-2 border-slate-300 bg-white text-slate-800 hover:bg-slate-50',
  }[variant];
  const s = {
    lg: 'min-h-[60px] px-6 text-xl rounded-2xl',
    md: 'min-h-[44px] px-4 text-base rounded-xl',
    sm: 'min-h-[36px] px-3 text-sm rounded-lg',
  }[size];
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 font-bold transition active:scale-[.98] disabled:opacity-50 ${v} ${s} ${className}`}
      {...rest}
    />
  );
}

export const Chip = ({ children, tone = 'slate' }: { children: ReactNode; tone?: 'slate' | 'green' | 'red' | 'amber' | 'indigo' }) => {
  const t = {
    slate: 'bg-slate-100 text-slate-700',
    green: 'bg-emerald-100 text-emerald-800',
    red: 'bg-rose-100 text-rose-800',
    amber: 'bg-amber-100 text-amber-900',
    indigo: 'bg-indigo-100 text-indigo-800',
  }[tone];
  return <span className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-semibold ${t}`}>{children}</span>;
};

export const MarksBadge = ({ max }: { max: number }) => (
  <span className="inline-flex rounded-full bg-indigo-600 px-3 py-1 text-sm font-black text-white">{max} Marks</span>
);

const STATUS_KEY: Record<ItemStatus, 'pending' | 'until8' | 'done' | 'doneGrace' | 'redo' | 'skipped'> = {
  pending: 'pending',
  until_8am: 'until8',
  done: 'done',
  done_morning_grace: 'doneGrace',
  redo: 'redo',
  skipped: 'skipped',
};
export const STATUS_CLASS: Record<ItemStatus, string> = {
  pending: 'bg-slate-200 text-slate-800',
  until_8am: 'bg-amber-300 text-amber-950',
  done: 'bg-emerald-600 text-white',
  done_morning_grace: 'bg-lime-300 text-lime-950',
  redo: 'bg-rose-600 text-white',
  skipped: 'bg-zinc-500 text-white',
};
export const STATUS_BORDER: Record<ItemStatus, string> = {
  pending: 'border-l-slate-300',
  until_8am: 'border-l-amber-400',
  done: 'border-l-emerald-500',
  done_morning_grace: 'border-l-lime-500',
  redo: 'border-l-rose-500',
  skipped: 'border-l-zinc-400',
};

export function StatusPill({ status }: { status: ItemStatus }) {
  const { tr } = useI18n();
  return <span className={`shrink-0 rounded-full px-3 py-1 text-sm font-bold ${STATUS_CLASS[status]}`}>{tr[STATUS_KEY[status]]}</span>;
}

export const TAG_LABEL: Record<string, string> = {
  none: '',
  compulsory: 'Compulsory',
  creative: 'Creative',
  unit_exercise: 'Unit Exercise',
  graph: 'Graph',
  geometry: 'Geometry',
  diagram: 'Diagram',
  map: 'Map',
};

/* ---------------- bottom sheet ---------------- */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4" onClick={onClose}>
      <div
        className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold">{title}</h2>
          <Btn variant="ghost" size="sm" onClick={onClose} aria-label="Close">
            ✕
          </Btn>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ---------------- header bits ---------------- */
export function LangToggle() {
  const { lang, setLang, tr } = useI18n();
  const next: Lang = lang === 'en' ? 'ta' : 'en';
  return (
    <button onClick={() => setLang(next)} className="rounded-full border-2 border-slate-300 bg-white px-3 py-1 text-sm font-bold">
      {lang === 'en' ? tr.lang : 'English'}
    </button>
  );
}

function SyncDot() {
  const s = useSyncStatus();
  const color =
    s.status === 'idle' ? 'bg-emerald-500' : s.status === 'syncing' ? 'bg-sky-500 animate-pulse' : s.status === 'local' ? 'bg-slate-400' : s.status === 'offline' ? 'bg-amber-500' : 'bg-rose-500';
  return (
    <button onClick={() => void syncNow()} className="mt-0.5 flex max-w-full items-center gap-2 text-xs font-semibold text-slate-500">
      <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${color}`} />
      <span className="truncate">{s.message}</span>
    </button>
  );
}

export function TrophyChip({ points, level }: { points: number; level: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-3 py-1 text-sm font-black text-amber-950">
      {level} {points}
    </span>
  );
}

function SyncBanner() {
  const s = useSyncStatus();
  const [busy, setBusy] = useState(false);
  if (s.status !== 'error') return null;
  return (
    <div className="border-b border-rose-200 bg-rose-50 px-4 py-2">
      <div className="mx-auto flex max-w-2xl flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 text-xs font-semibold text-rose-800">⚠️ {s.message}</p>
        <Btn size="sm" variant="outline" disabled={busy} onClick={async () => { setBusy(true); await syncNow(); setBusy(false); }}>
          Retry
        </Btn>
        <Btn size="sm" variant="outline" disabled={busy} onClick={async () => { setBusy(true); await resyncEverything(); setBusy(false); }}>
          Full resync
        </Btn>
      </div>
    </div>
  );
}

export function StreakChip({ days }: { days: number }) {
  const { tr } = useI18n();
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-orange-500 px-3 py-1 text-sm font-black text-white">
      🔥 {days} <span className="hidden font-semibold sm:inline">{tr.streak}</span>
    </span>
  );
}

/* ---------------- shell ---------------- */
export function AppShell({ title, role, children, right }: { title: string; role: Role; children: ReactNode; right?: ReactNode }) {
  const { tr } = useI18n();
  const { signOut, me } = useAuth();
  const openAsks = useLiveQuery(
    () => db.requests.filter((r) => !r.deleted && !r.resolved && r.author === 'sister').count(),
    [],
    0,
  );
  const nav =
    role === 'sister'
      ? [
          { to: '/', label: tr.today, icon: '🏠' },
          { to: '/pyq', label: tr.pyq, icon: '📚' },
          { to: '/mistakes', label: tr.mistakes, icon: '🧠' },
        ]
      : [
          { to: '/', label: 'Desk', icon: '🧑‍🏫' },
          { to: '/pyq', label: 'PYQ Bank', icon: '📚' },
          { to: '/mistakes', label: 'Vault', icon: '🧠' },
        ];
  return (
    <div className="min-h-dvh pb-28">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 py-3">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl font-black tracking-tight">{title}</h1>
            <SyncDot />
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {right}
            <LangToggle />
            <button onClick={() => void signOut()} className="rounded-full px-2 py-1 text-xs font-bold text-slate-500 underline" title={me?.name}>
              {tr.signOut}
            </button>
          </div>
        </div>
      </header>
      <SyncBanner />
      <main className="mx-auto max-w-2xl px-4 pt-5">{children}</main>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto grid max-w-2xl grid-cols-3">
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === '/'}
              className={({ isActive }) =>
                `flex min-h-[68px] flex-col items-center justify-center gap-0.5 text-sm font-bold ${isActive ? 'text-indigo-700' : 'text-slate-500'}`
              }
            >
              <span className="relative text-2xl leading-none">
                {n.icon}
                {role === 'mentor' && n.to === '/' && openAsks > 0 && (
                  <span className="absolute -right-2 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-600 px-1 text-[10px] font-black text-white">
                    {openAsks}
                  </span>
                )}
              </span>
              {n.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
