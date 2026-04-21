// ─────────────────────────────────────────────
//  ChessMemo · App Shell & Router
// ─────────────────────────────────────────────

import { BrowserRouter, Routes, Route, Link, useLocation } from 'react-router-dom';
import { useStore } from './store';
import { ReviewView } from './components/review/ReviewView';
import { DashboardPage } from './pages/DashboardPage';
import { LibraryPage } from './pages/LibraryPage';
import { EditorPage } from './pages/EditorPage';
import { StatsPage } from './pages/StatsPage';
import { QuestionEditorPage } from './pages/QuestionEditorPage';
import { T } from './components/ui';

// ── Sidebar ────────────────────────────────────

function Sidebar() {
  const loc = useLocation();
  const { dueCardCounts } = useStore();
  const totalDue = Object.values(dueCardCounts).reduce((a, b) => a + b, 0);

  const links = [
    { to: '/', icon: '♟', label: 'Home' },
    { to: '/review', icon: '🧠', label: 'Review', badge: totalDue > 0 ? totalDue : null },
    { to: '/library', icon: '📚', label: 'Library' },
    { to: '/stats', icon: '📈', label: 'Stats' },
  ];

  const active = (to: string) =>
    to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(to);

  return (
    <nav style={{
      width: 200, background: T.bg0,
      borderRight: `1px solid ${T.border}`,
      display: 'flex', flexDirection: 'column',
      padding: '0', flexShrink: 0,
      overflow: 'hidden',
    }}>
      <div style={{
        padding: '18px 16px 14px',
        fontSize: '1.1rem', fontWeight: 700,
        color: T.text0, letterSpacing: '-0.02em',
        borderBottom: `1px solid ${T.border}`,
        fontFamily: T.fontHeading,
      }}>
        Chess<span style={{ color: T.accent }}>Memo</span>
      </div>

      <div style={{ flex: 1, padding: '8px 8px' }}>
        {links.map(l => (
          <Link
            key={l.to}
            to={l.to}
            style={{
              display: 'flex', alignItems: 'center', gap: 10,
              padding: '9px 10px', marginBottom: 2,
              textDecoration: 'none', fontSize: 14,
              borderRadius: 7,
              color: active(l.to) ? T.text0 : T.text3,
              background: active(l.to) ? T.bg3 : 'transparent',
              fontWeight: active(l.to) ? 600 : 400,
              transition: 'color 0.12s, background 0.12s',
            }}
          >
            <span style={{ fontSize: 15 }}>{l.icon}</span>
            <span style={{ flex: 1 }}>{l.label}</span>
            {l.badge != null && (
              <span style={{
                background: T.accent, color: '#fff',
                borderRadius: 10, padding: '1px 7px',
                fontSize: 11, fontWeight: 700,
              }}>
                {l.badge}
              </span>
            )}
          </Link>
        ))}
      </div>
    </nav>
  );
}



// ── Layout wrapper ─────────────────────────────

function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Sidebar />
      <main style={{ flex: 1, overflowY: 'auto', background: T.bg1 }}>
        {children}
      </main>
    </div>
  );
}

// ── Root ────────────────────────────────────────

export default function App() {
  return (
    <BrowserRouter>
      <div style={{
        height: '100vh', width: '100vw', overflow: 'hidden',
        background: T.bg1,
        fontFamily: T.fontUi,
        colorScheme: 'dark',
      }}>
        <Routes>
          {/* Full-screen routes (no sidebar) */}
          <Route path="/review"              element={<ReviewView />} />
          <Route path="/editor/:lineId"      element={<EditorPage />} />
          <Route path="/editor/new/:deckId"  element={<EditorPage />} />
          <Route path="/editor/question/:deckId" element={<QuestionEditorPage />} />

          {/* Sidebar layout routes */}
          <Route path="/*" element={
            <AppLayout>
              <Routes>
                <Route path="/"        element={<DashboardPage />} />
                <Route path="/library" element={<LibraryPage />} />
                <Route path="/stats"   element={<StatsPage />} />
              </Routes>
            </AppLayout>
          } />
        </Routes>
      </div>
    </BrowserRouter>
  );
}
