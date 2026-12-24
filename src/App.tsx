import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { LangProvider } from './lib/i18n';
import { seedIfEmpty } from './lib/data';
import { startSync, syncNow } from './lib/sync';
import { isSupabaseConfigured } from './lib/supabase';
import { Toaster } from './components/ui';
import Login from './pages/Login';
import Today from './pages/Today';
import Mentor from './pages/Mentor';
import PyqBank from './pages/PyqBank';
import Mistakes from './pages/Mistakes';

export default function App() {
  return (
    <HashRouter>
      <LangProvider>
        <AuthProvider>
          <Root />
          <Toaster />
        </AuthProvider>
      </LangProvider>
    </HashRouter>
  );
}

function Root() {
  const { me, loading } = useAuth();

  useEffect(() => startSync(), []);
  useEffect(() => {
    if (me) void seedIfEmpty(me.mode === 'demo');
    if (me?.mode === 'supabase') void syncNow();
  }, [me?.userId]);

  if (loading) {
    return (
      <div className="grid min-h-dvh place-items-center text-xl font-bold text-indigo-700">
        SSLC Buddy…
      </div>
    );
  }
  if (!me) return <Login />;

  const isMentor = me.role === 'mentor';
  return (
    <Routes>
      <Route path="/" element={isMentor ? <Mentor /> : <Today />} />
      <Route path="/pyq" element={<PyqBank />} />
      <Route path="/mistakes" element={<Mistakes />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export const CLOUD_ENABLED = isSupabaseConfigured;
