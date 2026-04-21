// ─────────────────────────────────────────────
//  ChessMemo · Dashboard Page
//  Overview: due cards, recent studies, quick actions.
// ─────────────────────────────────────────────

import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Btn, Badge, EmptyState, T } from '../components/ui';
import { useStore } from '../store';

export function DashboardPage() {
  const navigate = useNavigate();
  const { studies, lines, loadStudies, dueCardCounts, moveCardCounts } = useStore();

  useEffect(() => { loadStudies(); }, []);

  const totalCards = Object.values(moveCardCounts).reduce((a, b) => a + b, 0);
  const totalDue   = Object.values(dueCardCounts).reduce((a, b) => a + b, 0);
  const totalLines = lines.length;

  // Studies sorted by how many due cards they have
  const studyStats = studies.map(s => {
    const sLines = lines.filter(l => l.studyId === s.id);
    const due    = sLines.reduce((a, l) => a + (dueCardCounts[l.id] ?? 0), 0);
    const total  = sLines.reduce((a, l) => a + (moveCardCounts[l.id] ?? 0), 0);
    return { study: s, due, total, lineCount: sLines.length };
  }).sort((a, b) => b.due - a.due);

  return (
    <div style={{
      padding: '40px 48px',
      maxWidth: 900,
      color: T.text0,
      fontFamily: T.fontUi,
    }}>
      {/* Hero */}
      <div style={{ marginBottom: 40 }}>
        <h1 style={{ fontSize: '2rem', fontWeight: 700, letterSpacing: '-0.03em', margin: '0 0 6px', fontFamily: T.fontHeading, color: T.text0 }}>
          ♟ ChessMemo
        </h1>
        <p style={{ color: T.text3, fontSize: 14, margin: 0 }}>
          Spaced repetition for chess preparation.
        </p>
      </div>

      {/* Stats strip */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)',
        gap: 12, marginBottom: 36,
      }}>
        {[
          { label: 'Due today', value: totalDue, accent: totalDue > 0, big: true },
          { label: 'Total cards', value: totalCards },
          { label: 'Lines', value: totalLines },
          { label: 'Studies', value: studies.length },
        ].map(({ label, value, accent, big }) => (
          <div key={label} style={{
            background: T.bg2,
            border: `1px solid ${accent ? T.accent + '44' : T.border}`,
            borderRadius: 10,
            padding: '16px 20px',
          }}>
            <div style={{
              fontSize: big ? 36 : 28,
              fontWeight: 700,
              color: accent ? T.accent : T.text0,
              lineHeight: 1,
            }}>
              {value}
            </div>
            <div style={{ fontSize: 11, color: T.text3, marginTop: 4, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              {label}
            </div>
          </div>
        ))}
      </div>

      {/* Primary CTA */}
      {totalDue > 0 ? (
        <div style={{
          background: T.accentDim,
          border: `1px solid ${T.accent}44`,
          borderRadius: 12,
          padding: '20px 24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 32,
        }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 700, color: T.text0 }}>
              You have {totalDue} card{totalDue !== 1 ? 's' : ''} due
            </div>
            <div style={{ fontSize: 13, color: T.text2, marginTop: 3 }}>
              Keep your retention high — review now.
            </div>
          </div>
          <Btn variant="primary" onClick={() => navigate('/review')} style={{ padding: '10px 24px', fontSize: 15 }}>
            Start Review →
          </Btn>
        </div>
      ) : (
        <div style={{
          background: T.bg2,
          border: `1px solid ${T.border}`,
          borderRadius: 12,
          padding: '20px 24px',
          marginBottom: 32,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <div style={{ fontSize: 15, color: T.text2 }}>
            {totalCards === 0 ? 'No cards yet — add some lines to get started.' : '✓ All caught up!'}
          </div>
          {totalCards === 0 && (
            <Btn variant="primary" onClick={() => navigate('/library')}>Go to Library →</Btn>
          )}
        </div>
      )}

      {/* Study breakdown */}
      {studyStats.length > 0 && (
        <div>
          <div style={{ fontSize: 12, color: T.text3, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 12 }}>
            Studies
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {studyStats.map(({ study, due, total, lineCount }) => (
              <div
                key={study.id}
                onClick={() => navigate(`/library?studyId=${study.id}`)}
                style={{
                  background: T.bg2,
                  border: `1px solid ${T.border}`,
                  borderRadius: 8,
                  padding: '12px 16px',
                  display: 'flex', alignItems: 'center', gap: 12,
                  cursor: 'pointer',
                  transition: 'border-color 0.12s',
                }}
                onMouseEnter={e => (e.currentTarget.style.borderColor = T.border2)}
                onMouseLeave={e => (e.currentTarget.style.borderColor = T.border)}
              >
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: T.text0 }}>{study.name}</div>
                  <div style={{ fontSize: 12, color: T.text3, marginTop: 2 }}>
                    {lineCount} lines · {total} cards
                  </div>
                </div>
                {due > 0
                  ? <Badge variant="accent">{due} due</Badge>
                  : total > 0
                    ? <Badge variant="success">✓ up to date</Badge>
                    : <Badge variant="muted">empty</Badge>
                }
                <span style={{ color: T.text3, fontSize: 12 }}>→</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {studies.length === 0 && (
        <EmptyState
          icon="♟"
          title="Welcome to ChessMemo"
          sub="Create a study, add lines, and start building your repertoire with spaced repetition."
          action={
            <div style={{ display: 'flex', gap: 10 }}>
              <Btn variant="primary" onClick={() => navigate('/library')}>Create first study</Btn>
            </div>
          }
        />
      )}
    </div>
  );
}
