import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase, setRemember } from './supabase';
import type { Role } from './types';

export interface Me {
  mode: 'demo' | 'supabase';
  userId: string;
  role: Role;
  name: string;
}

interface AuthCtx {
  me: Me | null;
  loading: boolean;
  demoSignIn: (role: Role, name: string, stay: boolean) => void;
  signIn: (email: string, password: string, role: Role, name: string, stay: boolean) => Promise<{ error?: string }>;
  signUp: (email: string, password: string, role: Role, name: string, stay: boolean) => Promise<{ error?: string; info?: string }>;
  signOut: () => Promise<void>;
}

const DEMO_KEY = 'sslc.demo';
const Ctx = createContext<AuthCtx | null>(null);

function readDemo(): Me | null {
  const raw = localStorage.getItem(DEMO_KEY) ?? sessionStorage.getItem(DEMO_KEY);
  return raw ? (JSON.parse(raw) as Me) : null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!supabase) {
      setMe(readDemo());
      setLoading(false);
      return;
    }
    const sb = supabase;
    let alive = true;
    const load = async (session: { user: { id: string; email?: string } } | null) => {
      if (!session) {
        if (alive) setMe(null);
        return;
      }
      const { data } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
      if (!alive) return;
      setMe(data ? { mode: 'supabase', userId: session.user.id, role: data.role as Role, name: data.display_name || session.user.email || '' } : null);
    };
    sb.auth.getSession().then(({ data }) => load(data.session)).finally(() => alive && setLoading(false));
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => {
      void load(session as any);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const demoSignIn: AuthCtx['demoSignIn'] = (role, name, stay) => {
    const m: Me = { mode: 'demo', userId: `demo-${role}`, role, name };
    setRemember(stay);
    const store = stay ? localStorage : sessionStorage;
    (stay ? sessionStorage : localStorage).removeItem(DEMO_KEY);
    store.setItem(DEMO_KEY, JSON.stringify(m));
    setMe(m);
  };

  const signIn: AuthCtx['signIn'] = async (email, password, role, name, stay) => {
    if (!supabase) return { error: 'Cloud sign-in is not configured.' };
    setRemember(stay);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    const uid = data.user!.id;
    let { data: prof } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    if (!prof) {
      const ins = await supabase
        .from('profiles')
        .insert({ id: uid, role, display_name: name || email.split('@')[0] })
        .select()
        .single();
      if (ins.error) return { error: ins.error.message };
      prof = ins.data;
    }
    setMe({ mode: 'supabase', userId: uid, role: prof.role as Role, name: prof.display_name || email });
    return {};
  };

  const signUp: AuthCtx['signUp'] = async (email, password, role, name, stay) => {
    if (!supabase) return { error: 'Cloud sign-up is not configured.' };
    setRemember(stay);
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) return { error: error.message };
    if (!data.session) return { info: 'Check your email to confirm the account, then sign in.' };
    await supabase.from('profiles').insert({ id: data.user!.id, role, display_name: name || email.split('@')[0] });
    setMe({ mode: 'supabase', userId: data.user!.id, role, name: name || email });
    return {};
  };

  const signOut = async () => {
    if (supabase) await supabase.auth.signOut();
    localStorage.removeItem(DEMO_KEY);
    sessionStorage.removeItem(DEMO_KEY);
    setMe(null);
  };

  return <Ctx.Provider value={{ me, loading, demoSignIn, signIn, signUp, signOut }}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside AuthProvider');
  return c;
}
