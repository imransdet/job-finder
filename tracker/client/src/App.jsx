import { useState, useEffect } from 'react';
import { Routes, Route, NavLink, Navigate } from 'react-router-dom';
import { api, getToken } from './lib/api.js';
import Login from './components/Login.jsx';
import { Spinner } from './components/States.jsx';
import Dashboard from './pages/Dashboard.jsx';
import PlatformTab from './pages/PlatformTab.jsx';
import AllJobs from './pages/AllJobs.jsx';
import TopMatches from './pages/TopMatches.jsx';
import Applied from './pages/Applied.jsx';
import Schedules from './pages/Schedules.jsx';
import Settings from './pages/Settings.jsx';

// Tabs marked hidden are hidden from the nav (routes still exist).
const TABS = [
  { to: '/', label: 'Dashboard', end: true, hidden: true },
  { to: '/linkedin', label: 'LinkedIn', hidden: true },
  { to: '/xing', label: 'Xing', hidden: true },
  { to: '/stepstone', label: 'StepStone', hidden: true },
  { to: '/all', label: 'All Jobs', hidden: true },
  { to: '/top-matches', label: 'Top Matches' },
  { to: '/applied', label: 'Applied' },
  { to: '/schedules', label: 'Schedules' },
  { to: '/settings', label: 'Settings', hidden: true },
];

export default function App() {
  const [authState, setAuthState] = useState('checking'); // checking | needsLogin | ready

  const check = async () => {
    try {
      const health = await api.health();
      if (!health.authRequired || getToken()) {
        setAuthState('ready');
      } else {
        setAuthState('needsLogin');
      }
    } catch {
      // Backend unreachable — let the app render and surface errors per-page.
      setAuthState('ready');
    }
  };

  useEffect(() => {
    check();
  }, []);

  if (authState === 'checking') return <Spinner label="Starting…" />;
  if (authState === 'needsLogin') return <Login onSuccess={() => setAuthState('ready')} />;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold text-brand-600">🎯 Job Tracker</span>
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-2">
          {TABS.filter((t) => !t.hidden).map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  isActive ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`
              }
            >
              {t.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        <Routes>
          <Route path="/" element={<Navigate to="/top-matches" replace />} />
          <Route path="/linkedin" element={<PlatformTab platform="LinkedIn" />} />
          <Route path="/xing" element={<PlatformTab platform="Xing" />} />
          <Route path="/stepstone" element={<PlatformTab platform="StepStone" />} />
          <Route path="/all" element={<AllJobs />} />
          <Route path="/top-matches" element={<TopMatches />} />
          <Route path="/applied" element={<Applied />} />
          <Route path="/schedules" element={<Schedules />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/top-matches" replace />} />
        </Routes>
      </main>
    </div>
  );
}
