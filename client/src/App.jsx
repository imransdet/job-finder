import { useState, useEffect } from 'react';
import { Routes, Route, NavLink, Navigate } from 'react-router-dom';
import { api, getToken } from './lib/api.js';
import SearchBar from './components/SearchBar.jsx';
import Login from './components/Login.jsx';
import { Spinner } from './components/States.jsx';
import Dashboard from './pages/Dashboard.jsx';
import PlatformTab from './pages/PlatformTab.jsx';
import AllJobs from './pages/AllJobs.jsx';
import TopMatches from './pages/TopMatches.jsx';
import Applied from './pages/Applied.jsx';
import Settings from './pages/Settings.jsx';

const TABS = [
  { to: '/', label: 'Dashboard', end: true, disabled: true },
  { to: '/linkedin', label: 'LinkedIn', disabled: true },
  { to: '/xing', label: 'Xing', disabled: true },
  { to: '/stepstone', label: 'StepStone', disabled: true },
  { to: '/all', label: 'All Jobs', disabled: true },
  { to: '/top-matches', label: 'Top Matches', disabled: false },
  { to: '/applied', label: 'Applied', disabled: false },
  { to: '/settings', label: 'Settings', disabled: true },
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
          <SearchBar />
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-2">
          {TABS.map((t) =>
            t.disabled ? (
              <span
                key={t.to}
                className="whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium text-slate-300 cursor-not-allowed select-none"
                title="Coming soon"
              >
                {t.label}
              </span>
            ) : (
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
            )
          )}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        <Routes>
          <Route path="/" element={<Navigate to="/applied" replace />} />
          <Route path="/linkedin" element={<PlatformTab platform="LinkedIn" />} />
          <Route path="/xing" element={<PlatformTab platform="Xing" />} />
          <Route path="/stepstone" element={<PlatformTab platform="StepStone" />} />
          <Route path="/all" element={<AllJobs />} />
          <Route path="/top-matches" element={<TopMatches />} />
          <Route path="/applied" element={<Applied />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/applied" replace />} />
        </Routes>
      </main>
    </div>
  );
}
