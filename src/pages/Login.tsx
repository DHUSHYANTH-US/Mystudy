import { useState, type FormEvent } from 'react';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';
import { isSupabaseConfigured } from '../lib/supabase';
import { Btn, LangToggle } from '../components/ui';
import type { Role } from '../lib/types';

export default function Login() {
  const { demoSignIn, signIn, signUp } = useAuth();
  const { lang } = useI18n();
  const cloud = isSupabaseConfigured;
  const [role, setRole] = useState<Role>('sister');
  const [name, setName] = useState('');
  const [stay, setStay] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signup, setSignup] = useState(false);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const submitCloud = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    setInfo('');
    const displayName = name.trim() || email.split('@')[0];
    const res: { error?: string; info?: string } = signup
      ? await signUp(email.trim(), password, role, displayName, stay)
      : await signIn(email.trim(), password, role, displayName, stay);
    setBusy(false);
    if (res.error) setErr(res.error);
    if ('info' in res && res.info) setInfo(res.info);
  };

  return (
    <div className="min-h-dvh bg-gradient-to-b from-indigo-600 via-indigo-500 to-orange-300 px-4 py-8">
      <div className="mx-auto flex max-w-md justify-end">
        <LangToggle />
      </div>
      <div className="mx-auto mt-4 max-w-md rounded-3xl bg-white p-6 shadow-2xl">
        <div className="flex flex-col items-center text-center">
          <img src="/icon.svg" alt="" className="h-20 w-20 rounded-3xl shadow-lg" />
          <h1 className="mt-3 text-3xl font-black">SSLC Buddy</h1>
          <p className="mt-1 text-sm font-semibold text-slate-500">
            {lang === 'ta' ? 'தினசரி பயிற்சி · இரண்டு பேர் மட்டும்' : 'Daily practice · just the two of you'}
          </p>
          <span
            className={`mt-3 rounded-full px-3 py-1 text-xs font-bold ${cloud ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}`}
          >
            {cloud ? 'Cloud sync on (Supabase)' : 'Demo mode · works offline on this phone'}
          </span>
        </div>

        {!cloud && (
          <div className="mt-6 space-y-4">
            <p className="text-center text-lg font-bold">Who are you?</p>
            <div className="grid gap-3">
              <RoleButton active={role === 'sister'} onClick={() => { setRole('sister'); setName(''); }} icon="🎓" title="I'm the Student" sub="Class 10 · Snap & Done" />
              <RoleButton active={role === 'mentor'} onClick={() => { setRole('mentor'); setName(''); }} icon="🧑‍🏫" title="I'm the Mentor" sub="Hostel desk · review & marking" />
            </div>
            <input
              className="w-full rounded-2xl border-2 border-slate-300 px-4 py-3"
              placeholder={role === 'sister' ? 'Your name (e.g. Priya)' : 'Your name (e.g. Arun)'}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <StayToggle stay={stay} setStay={setStay} />
            <Btn size="lg" className="w-full" onClick={() => demoSignIn(role, name.trim() || (role === 'sister' ? 'Sister' : 'Mentor'), stay)}>
              Enter SSLC Buddy →
            </Btn>
          </div>
        )}

        {cloud && (
          <form onSubmit={submitCloud} className="mt-6 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setRole('sister')} className={`rounded-2xl border-2 p-3 font-bold ${role === 'sister' ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200'}`}>
                🎓 Student
              </button>
              <button type="button" onClick={() => setRole('mentor')} className={`rounded-2xl border-2 p-3 font-bold ${role === 'mentor' ? 'border-indigo-600 bg-indigo-50' : 'border-slate-200'}`}>
                🧑‍🏫 Mentor
              </button>
            </div>
            <input type="email" required placeholder="Email" className="w-full rounded-2xl border-2 border-slate-300 px-4 py-3" value={email} onChange={(e) => setEmail(e.target.value)} />
            <input type="password" required minLength={6} placeholder="Password" className="w-full rounded-2xl border-2 border-slate-300 px-4 py-3" value={password} onChange={(e) => setPassword(e.target.value)} />
            {signup && <input placeholder="Display name" className="w-full rounded-2xl border-2 border-slate-300 px-4 py-3" value={name} onChange={(e) => setName(e.target.value)} />}
            <StayToggle stay={stay} setStay={setStay} />
            {err && <p className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{err}</p>}
            {info && <p className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-700">{info}</p>}
            <Btn type="submit" size="lg" className="w-full" disabled={busy}>
              {busy ? '…' : signup ? 'Create account' : 'Sign in'}
            </Btn>
            <button type="button" className="w-full text-sm font-semibold text-indigo-700 underline" onClick={() => setSignup((s) => !s)}>
              {signup ? 'I already have an account' : 'Create a new account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function RoleButton({ active, onClick, icon, title, sub }: { active: boolean; onClick: () => void; icon: string; title: string; sub: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-h-[84px] items-center gap-4 rounded-2xl border-2 p-4 text-left transition ${active ? 'border-indigo-600 bg-indigo-50 shadow' : 'border-slate-200 bg-white'}`}
    >
      <span className="text-4xl">{icon}</span>
      <span>
        <span className="block text-xl font-extrabold">{title}</span>
        <span className="block text-sm font-semibold text-slate-500">{sub}</span>
      </span>
    </button>
  );
}

function StayToggle({ stay, setStay }: { stay: boolean; setStay: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-slate-50 p-3 font-semibold">
      <input type="checkbox" className="h-6 w-6 accent-indigo-600" checked={stay} onChange={(e) => setStay(e.target.checked)} />
      Stay signed in on this phone
    </label>
  );
}
