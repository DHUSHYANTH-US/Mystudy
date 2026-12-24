import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/** When these are missing the app runs in demo/local mode (IndexedDB + localStorage only). */
export const isSupabaseConfigured = Boolean(url && anonKey);

const REMEMBER_KEY = 'sslc.remember';

/** "Stay signed in": remembered sessions live in localStorage, others in sessionStorage. */
const sessionStore = {
  getItem: (k: string) => sessionStorage.getItem(k) ?? localStorage.getItem(k),
  setItem: (k: string, v: string) => {
    const remember = localStorage.getItem(REMEMBER_KEY) !== '0';
    if (remember) {
      sessionStorage.removeItem(k);
      localStorage.setItem(k, v);
    } else {
      localStorage.removeItem(k);
      sessionStorage.setItem(k, v);
    }
  },
  removeItem: (k: string) => {
    localStorage.removeItem(k);
    sessionStorage.removeItem(k);
  },
};

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, anonKey!, {
      auth: { persistSession: true, autoRefreshToken: true, storage: sessionStore, storageKey: 'sslc-auth' },
    })
  : null;

export function setRemember(stay: boolean) {
  localStorage.setItem(REMEMBER_KEY, stay ? '1' : '0');
}
