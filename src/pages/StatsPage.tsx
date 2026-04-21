// ─────────────────────────────────────────────
//  ChessMemo · Stats Page
//  Retention by deck, daily review forecast,
//  review history table, FSRS health overview.
// ─────────────────────────────────────────────

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../store';
import { reviewLogDB, moveCardDB } from '../db';
import { retrievability } from '../fsrs';
import { T, Btn, Badge, Spinner } from '../components/ui';
import type { ReviewResult, MoveCard, Deck } from '../types';

// ─────────────────────────────────────────────
//  Data helpers
// ─────────────────────────────────────────────

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function dayKey(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10);
}

function getLast30Days(): string[] {
  const days: string[] = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

function getNext14Days(): string[] {
  const days: string[] = [];
  for (let i = 0; i <= 13; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}

// ─────────────────────────────────────────────
//  Mini bar chart (SVG)
// ─────────────────────────────────────────────

function BarChart({
  data, color, height = 80, labelEvery = 5,
}: {
  data: { label: string; value: number }[];
  color: string;
  height?: number;
  labelEvery?: number;
}) {
  const max = Math.max(...data.map(d => d.value), 1);
  const barW = 100 / data.length;

  return (
    <svg width="100%" height={height + 24} style={{ overflow: 'visible' }}>
      {data.map((d, i) => {
        const barH = (d.value / max) * height;
        const x = i * barW;
        return (
          <g key={i}>
            <rect
              x={`${x + barW * 0.1}%`}
              y={height - barH}
              width={`${barW * 0.8}%`}
              height={barH}
              rx={2}
              fill={d.value === 0 ? T.border : color}
              opacity={0.85}
            />
            {d.value > 0 && (
              <text
                x={`${x + barW / 2}%`}
                y={height - barH - 4}
                textAnchor="middle"
                fontSize={8}
                fontWeight={600}
                fill={T.text2}
              >
                {d.value}
              </text>
            )}
            {i % labelEvery === 0 && (
              <text
                x={`${x + barW / 2}%`}
                y={height + 16}
                textAnchor="middle"
                fontSize={9}
                fill={T.text3}
              >
                {d.label.slice(5)} {/* MM-DD */}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ─────────────────────────────────────────────
//  Retention gauge (simple arc)
// ─────────────────────────────────────────────

function RetentionGauge({ pct }: { pct: number }) {
  const color = pct >= 80 ? T.success : pct >= 60 ? T.warn : T.danger;
  const r = 36;
  const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;

  return (
    <div style={{ position: 'relative', width: 90, height: 90 }}>
      <svg width={90} height={90} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={45} cy={45} r={r} fill="none" stroke={T.bg3} strokeWidth={8} />
        <circle
          cx={45} cy={45} r={r}
          fill="none"
          stroke={color}
          strokeWidth={8}
          strokeDasharray={`${dash} ${circ}`}
          strokeLinecap="round"
          style={{ transition: 'stroke-dasharray 0.6s ease' }}
        />
      </svg>
      <div style={{
        position: 'absolute', inset: 0,
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center',
      }}>
        <span style={{ fontSize: 18, fontWeight: 700, color, lineHeight: 1 }}>{pct}%</span>
        <span style={{ fontSize: 9, color: T.text3, marginTop: 2 }}>retention</span>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
//  Deck stats row
// ─────────────────────────────────────────────

function DeckStatsRow({
  deck, cards,
}: {
  deck: Deck;
  cards: MoveCard[];
}) {
  const navigate = useNavigate();
  if (!cards.length) return null;

  const now = Date.now();
  const avgRetention = cards.length
    ? Math.round(cards.reduce((s, c) => s + retrievability(c.fsrsState) * 100, 0) / cards.length)
    : 0;
  const due     = cards.filter(c => c.fsrsState.due <= now).length;
  const mature  = cards.filter(c => c.fsrsState.reps >= 3).length;
  const newCards = cards.filter(c => c.fsrsState.state === 'new').length;

  return (
    <div style={{
      background: T.bg2, border: `1px solid ${T.border}`,
      borderRadius: 10, padding: '16px 20px',
      display: 'flex', alignItems: 'center', gap: 20,
    }}>
      <RetentionGauge pct={avgRetention} />

      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: T.text0, marginBottom: 8 }}>
          {deck.name}
        </div>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <Stat label="Total cards" value={cards.length} />
          <Stat label="Due now"     value={due}      accent={due > 0 ? T.accent : undefined} />
          <Stat label="Mature"      value={mature}   />
          <Stat label="New"         value={newCards} />
        </div>
      </div>

      {due > 0 && (
        <Btn
          variant="primary"
          onClick={() => navigate(`/review?deckId=${deck.id}`)}
        >
          Review {due}
        </Btn>
      )}
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: string }) {
  return (
    <div>
      <div style={{ fontSize: 20, fontWeight: 700, color: accent ?? T.text0, lineHeight: 1 }}>
        {value}
      </div>
      <div style={{ fontSize: 11, color: T.text3, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
        {label}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
//  Stats Page
// ─────────────────────────────────────────────

export function StatsPage() {
  const { decks, lines, loadStudies } = useStore();
  const [loading, setLoading] = useState(true);
  const [reviewLog, setReviewLog] = useState<ReviewResult[]>([]);
  const [allMoveCards, setAllMoveCards] = useState<MoveCard[]>([]);

  useEffect(() => {
    const init = async () => {
      await loadStudies();
      const [log, cards] = await Promise.all([
        reviewLogDB.getAll(),
        // Load all move cards across all decks
        (async () => {
          const allLines = useStore.getState().lines;
          const nested = await Promise.all(allLines.map(l => moveCardDB.getByLine(l.id)));
          return nested.flat();
        })(),
      ]);
      setReviewLog(log.sort((a, b) => b.reviewedAt - a.reviewedAt));
      setAllMoveCards(cards);
      setLoading(false);
    };
    init();
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: T.bg1 }}>
        <Spinner size={32} />
      </div>
    );
  }

  // ── Review activity (last 30 days) ────────────

  const last30 = getLast30Days();
  const reviewsByDay = Object.fromEntries(last30.map(d => [d, 0]));
  reviewLog.forEach(r => {
    const k = dayKey(r.reviewedAt);
    if (k in reviewsByDay) reviewsByDay[k]++;
  });
  const activityData = last30.map(d => ({ label: d, value: reviewsByDay[d] }));

  // ── Due forecast (next 14 days) ────────────────

  const forecastByDay = Object.fromEntries(getNext14Days().map(d => [d, 0]));
  allMoveCards.forEach(c => {
    const k = dayKey(c.fsrsState.due);
    if (k in forecastByDay) forecastByDay[k]++;
  });
  const forecastData = getNext14Days().map(d => ({ label: d, value: forecastByDay[d] }));

  // ── Overall stats ─────────────────────────────

  const totalReviews = reviewLog.length;
  const totalCards   = allMoveCards.length;
  const now          = Date.now();
  const dueNow       = allMoveCards.filter(c => c.fsrsState.due <= now).length;
  const matureCards  = allMoveCards.filter(c => c.fsrsState.reps >= 3).length;
  const avgRetention = totalCards
    ? Math.round(allMoveCards.reduce((s, c) => s + retrievability(c.fsrsState) * 100, 0) / totalCards)
    : 0;

  // Streak (consecutive days with at least 1 review)
  const reviewDays = new Set(reviewLog.map(r => dayKey(r.reviewedAt)));
  let streak = 0;
  for (let i = 0; i <= 365; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    if (reviewDays.has(d.toISOString().slice(0, 10))) {
      streak++;
    } else {
      break;
    }
  }

  return (
    <div style={{
      padding: '36px 40px 60px',
      color: T.text0,
      fontFamily: T.fontUi,
      maxWidth: 960,
    }}>
      <h1 style={{ fontSize: 28, fontWeight: 700, margin: '0 0 28px', letterSpacing: '-0.02em' }}>
        Stats
      </h1>

      {/* Top stats strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12, marginBottom: 32 }}>
        {[
          { label: 'Total reviews', value: totalReviews },
          { label: 'Total cards',   value: totalCards },
          { label: 'Due now',       value: dueNow,       accent: dueNow > 0 },
          { label: 'Mature cards',  value: matureCards   },
          { label: 'Streak (days)', value: streak,        accent: streak >= 3 },
        ].map(({ label, value, accent }) => (
          <div key={label} style={{
            background: T.bg2, border: `1px solid ${accent ? T.accent + '44' : T.border}`,
            borderRadius: 10, padding: '14px 16px',
          }}>
            <div style={{ fontSize: 28, fontWeight: 700, color: accent ? T.accent : T.text0, lineHeight: 1 }}>
              {value}
            </div>
            <div style={{ fontSize: 11, color: T.text3, marginTop: 4, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              {label}
            </div>
          </div>
        ))}
      </div>

      {/* Charts row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 32 }}>
        {/* Activity */}
        <div style={{ background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 10, padding: '16px 20px' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: T.text1, marginBottom: 16 }}>
            Review activity — last 30 days
          </div>
          <BarChart data={activityData} color={T.accent} labelEvery={5} />
          <div style={{ fontSize: 12, color: T.text3, marginTop: 6 }}>
            {totalReviews} total reviews
          </div>
        </div>

        {/* Forecast */}
        <div style={{ background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 10, padding: '16px 20px' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: T.text1, marginBottom: 16 }}>
            Due forecast — next 14 days
          </div>
          <BarChart data={forecastData} color={T.warn} height={80} labelEvery={3} />
          <div style={{ fontSize: 12, color: T.text3, marginTop: 6 }}>
            {dueNow} due today · {forecastData.reduce((s, d) => s + d.value, 0)} total upcoming
          </div>
        </div>
      </div>

      {/* Overall retention */}
      <div style={{
        background: T.bg2, border: `1px solid ${T.border}`,
        borderRadius: 10, padding: '16px 20px', marginBottom: 32,
        display: 'flex', alignItems: 'center', gap: 20,
      }}>
        <RetentionGauge pct={avgRetention} />
        <div>
          <div style={{ fontSize: 16, fontWeight: 700, color: T.text0, marginBottom: 4 }}>
            Overall estimated retention
          </div>
          <div style={{ fontSize: 13, color: T.text3, lineHeight: 1.5 }}>
            Based on FSRS forgetting curve across all {totalCards} cards.
            {avgRetention >= 80 && ' Great shape — keep reviewing consistently.'}
            {avgRetention >= 60 && avgRetention < 80 && ' Getting there — a few cards are slipping.'}
            {avgRetention < 60 && totalCards > 0 && ' Several cards need attention.'}
          </div>
        </div>
      </div>

      {/* Per-deck breakdown */}
      {decks.length > 0 && (
        <div style={{ marginBottom: 32 }}>
          <div style={{ fontSize: 13, color: T.text3, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 12 }}>
            By deck
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {decks.map(deck => {
              const deckLines = lines.filter(l => l.deckId === deck.id);
              const deckLineIds = new Set(deckLines.map(l => l.id));
              const deckCards = allMoveCards.filter(c => deckLineIds.has(c.lineId));
              return (
                <DeckStatsRow key={deck.id} deck={deck} cards={deckCards} />
              );
            })}
          </div>
        </div>
      )}

      {/* Recent review log */}
      {reviewLog.length > 0 && (
        <div>
          <div style={{ fontSize: 13, color: T.text3, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 12 }}>
            Recent reviews
          </div>
          <div style={{
            background: T.bg2, border: `1px solid ${T.border}`,
            borderRadius: 10, overflow: 'hidden',
          }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: `1px solid ${T.border}` }}>
                  {['Date', 'Card', 'Rating', 'Time', 'Graded by'].map(h => (
                    <th key={h} style={{
                      padding: '10px 16px', textAlign: 'left',
                      color: T.text3, fontWeight: 600, fontSize: 11,
                      textTransform: 'uppercase', letterSpacing: '0.06em',
                    }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {reviewLog.slice(0, 50).map((r, i) => {
                  const ratingColor: Record<number, string> = {
                    1: T.danger, 2: T.warn, 3: T.success, 4: T.accent,
                  };
                  const ratingLabel: Record<number, string> = {
                    1: 'Again', 2: 'Hard', 3: 'Good', 4: 'Easy',
                  };
                  return (
                    <tr
                      key={i}
                      style={{
                        borderBottom: `1px solid ${T.border}`,
                        background: i % 2 === 0 ? 'transparent' : T.bg1,
                      }}
                    >
                      <td style={{ padding: '8px 16px', color: T.text3 }}>
                        {formatDate(r.reviewedAt)}
                      </td>
                      <td style={{ padding: '8px 16px', color: T.text2 }}>
                        <code style={{ fontSize: 11, color: T.text3 }}>
                          {r.cardType} · {r.cardId.slice(0, 8)}
                        </code>
                      </td>
                      <td style={{ padding: '8px 16px' }}>
                        <span style={{
                          color: ratingColor[r.rating],
                          fontWeight: 700, fontSize: 12,
                        }}>
                          {ratingLabel[r.rating]}
                        </span>
                      </td>
                      <td style={{ padding: '8px 16px', color: T.text3, fontVariantNumeric: 'tabular-nums' }}>
                        {(r.responseTimeMs / 1000).toFixed(1)}s
                      </td>
                      <td style={{ padding: '8px 16px' }}>
                        <Badge variant={r.autoGraded && !r.manualOverride ? 'muted' : 'accent'}>
                          {r.manualOverride ? 'manual override' : r.autoGraded ? 'auto' : 'manual'}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {reviewLog.length > 50 && (
              <div style={{ padding: '10px 16px', color: T.text3, fontSize: 12, borderTop: `1px solid ${T.border}` }}>
                Showing 50 of {reviewLog.length} reviews
              </div>
            )}
          </div>
        </div>
      )}

      {reviewLog.length === 0 && (
        <div style={{
          textAlign: 'center', padding: '60px 0', color: T.text3,
        }}>
          No reviews yet. Start a session to see stats here.
        </div>
      )}
    </div>
  );
}
