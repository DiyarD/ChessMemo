// ─────────────────────────────────────────────
//  ChessMemo · ReviewView
// ─────────────────────────────────────────────

import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useReviewSession } from '../../hooks/useReviewSession';
import { useChessBoard }    from '../../hooks/useChessBoard';
import { ChessBoard }       from '../board/ChessBoard';
import type { NagMap }      from '../board/ChessBoard';
import { EvalBar }          from '../board/EvalBar';
import { isMoveCard } from '../../types';
import type { FSRSRating, MoveCard, QuestionCard } from '../../types';
import { T } from '../ui';
import { Chess } from 'chess.js';

function CopyFenButton({ fen }: { fen: string }) {
  const [copied, setCopied] = useState(false);
  const onCopy = useCallback(() => {
    navigator.clipboard.writeText(fen);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, [fen]);
  return (
    <button onClick={onCopy} style={{
      background: T.bg2, border: `1px solid ${T.border}`,
      color: copied ? T.success : T.text3, cursor: 'pointer',
      fontSize: '0.7rem', fontFamily: 'inherit', padding: '4px 8px', borderRadius: 5,
    }}>
      {copied ? '✓ copied' : '📋 FEN'}
    </button>
  );
}

const GRADE_LABELS: Record<FSRSRating, string> = { 1: 'Again', 2: 'Hard', 3: 'Good', 4: 'Easy' };
const GRADE_KEYS:   Record<string, FSRSRating>  = { '1': 1, '2': 2, '3': 3, '4': 4 };
const GRADE_COLORS: Record<FSRSRating, string>  = {
  1: T.danger, 2: T.warn, 3: T.success, 4: T.accent,
};

export function ReviewView() {
  const navigate  = useNavigate();
  const [params]  = useSearchParams();
  const deckId    = params.get('deckId') ?? undefined;
  const session = useReviewSession({ deckId });
  const {
    phase, currentCard, currentLine, playerColor,
    boardFen, revealFen, visibleAnnotation,
    pendingAutoGrade,
    remaining, totalDue, correct, wrong,
    beginCard, handleUserMove, revealQuestion, grade,
  } = session;

  const [manualPick, setManualPick] = useState<FSRSRating | undefined>(undefined);

  useEffect(() => {
    if (phase === 'prompt' || phase === 'question') {
      setManualPick(undefined);
    }
  }, [phase]);

  console.log('[DEBUG ReviewView]', {
    phase,
    currentCard: currentCard ? { id: currentCard.id, moveIndex: (currentCard as any).moveIndex, lineId: (currentCard as any).lineId } : null,
    currentLine: currentLine ? { id: currentLine.id, playerColor: currentLine.playerColor, movesCount: currentLine.moves.length, startFen: currentLine.startFen } : null,
    playerColor,
    boardFen: boardFen?.split(' ')[1],
    queueLength: totalDue,
    remaining,
  });

  // ── Board hook ────────────────────────────────
  const board = useChessBoard({
    initialFen:  boardFen,
    orientation: playerColor === 'black' ? 'black' : 'white',
    playerColor: playerColor,
    mode:        phase === 'awaiting_move' ? 'review' : 'viewer',
    onMove:      handleUserMove,
  });

  // Auto-begin: immediately transition from prompt to awaiting_move
  useEffect(() => {
    if (phase === 'prompt') {
      beginCard();
    }
  }, [phase, beginCard]);

  // Auto-reveal question cards
  useEffect(() => {
    if (phase === 'question') {
      revealQuestion();
    }
  }, [phase, revealQuestion]);

  // ── Guard against double-grading ──────────────
  const gradingRef = useRef(false);
  const safeGrade = useCallback(async (rating: FSRSRating, override: boolean) => {
    if (gradingRef.current) return;
    gradingRef.current = true;
    await grade(rating, override);
    gradingRef.current = false;
  }, [grade]);

  // Sync board when FEN or phase changes
  useEffect(() => {
    const targetFen = revealFen ?? boardFen;
    board.resetToFen(targetFen);
    requestAnimationFrame(() => {
      board.setInteractable(phase === 'awaiting_move');
    });
  }, [boardFen, revealFen, phase]);

  // Sync orientation when playerColor changes
  useEffect(() => {
    board.setOrientation(playerColor === 'black' ? 'black' : 'white');
  }, [playerColor]);

  // Sync annotation shapes
  useEffect(() => {
    board.setAnnotationShapes(
      visibleAnnotation.arrows,
      visibleAnnotation.highlights,
    );
  }, [visibleAnnotation]);

  // Compute NAG map for review — only show AFTER the move is answered
  const reviewNagMap = useMemo((): NagMap => {
    const map: NagMap = {};
    if (!isMoveCard(currentCard)) return map;
    if (phase === 'prompt' || phase === 'awaiting_move') return map;
    const nag = currentCard.annotation?.nag;
    if (!nag) return map;
    const line = currentLine;
    if (!line) return map;
    const chess = new Chess(line.startFen);
    for (let i = 0; i < currentCard.moveIndex; i++) {
      try { chess.move(line.moves[i]); } catch { return map; }
    }
    try {
      const m = chess.move(currentCard.expectedMoves[0]);
      if (m) {
        map[m.to] = nag;
      } else {
        console.warn('[ReviewView] NAG - chess.move returned null for', currentCard.expectedMoves[0], 'at moveIndex', currentCard.moveIndex);
      }
    } catch (e) {
      console.warn('[ReviewView] NAG - chess.move threw:', e, 'for move', currentCard.expectedMoves[0], 'at moveIndex', currentCard.moveIndex);
    }
    return map;
  }, [currentCard, currentLine, phase]);

  // ── Single keyboard handler ──
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === ' ' && (phase === 'prompt' || phase === 'question')) { 
        e.preventDefault(); 
        phase === 'prompt' ? beginCard() : revealQuestion(); 
        return; 
      }
      if (e.key === ' ' && (phase === 'correct' || phase === 'wrong')) {
        e.preventDefault();
        const isOverride = manualPick !== undefined;
        const rating = manualPick ?? pendingAutoGrade?.rating ?? 3;
        safeGrade(rating, isOverride);
        return;
      }
      // Manual grade keys 1-4 - just pick, don't grade yet
      if ((phase === 'wrong' || phase === 'correct' || phase === 'revealed')) {
        const r = GRADE_KEYS[e.key];
        if (r) { e.preventDefault(); setManualPick(r); return; }
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [phase, pendingAutoGrade, manualPick, beginCard, revealQuestion, safeGrade]);

  // ── Render ────────────────────────────────────

  if (phase === 'loading') return <Center><span style={{ color: T.text3 }}>Loading…</span></Center>;
  if (phase === 'done')    return <Done total={totalDue} correct={correct} wrong={wrong} onBack={() => navigate(-1)} />;

  const showEval = !!(
    (currentLine?.annotation?.showEngineEval ||
     (isMoveCard(currentCard) && (currentCard as MoveCard).annotation?.showEngineEval))
    && (phase === 'correct' || phase === 'wrong' || phase === 'revealed')
  );

  const hasNote = visibleAnnotation.note.trim().length > 0;

  return (
    <div style={{
      display: 'flex', flexDirection: 'column',
      height: '100vh', overflow: 'hidden',
      background: T.bg1, color: T.text0,
      fontFamily: T.fontUi,
    }}>

      {/* Progress bar + stats */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '10px 16px',
        borderBottom: `1px solid ${T.border}`,
        background: T.bg0, flexShrink: 0,
      }}>
        <button onClick={() => navigate(-1)} style={backBtnStyle}>←</button>
        <div style={{ flex: 1, height: 4, background: T.bg3, borderRadius: 2, overflow: 'hidden' }}>
          <div style={{
            height: '100%',
            width: `${totalDue ? ((totalDue - remaining) / totalDue) * 100 : 0}%`,
            background: T.accent, transition: 'width 0.3s', borderRadius: 2,
          }} />
        </div>
        <span style={{ fontSize: '0.8rem', color: T.text3, whiteSpace: 'nowrap' }}>
          <span style={{ color: T.success }}>✓{correct}</span>
          {' · '}
          <span style={{ color: T.danger }}>✗{wrong}</span>
          {' · '}
          {remaining} left
        </span>
      </div>

      {/* Prompt */}
      {(currentLine?.prompt || (currentCard as QuestionCard)?.question) && (
        <div style={{
          margin: '8px 16px 0', padding: '8px 12px',
          background: T.bg2, border: `1px solid ${T.border}`,
          borderRadius: 7, fontSize: '0.9rem', color: T.text2, lineHeight: 1.5, flexShrink: 0,
        }}>
          {isMoveCard(currentCard)
            ? currentLine?.variationHint ?? currentLine?.prompt
            : (currentCard as QuestionCard)?.question}
        </div>
      )}

      {/* Board — fills available space */}
      <div style={{
        flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: '8px 16px', gap: 10, minHeight: 0, overflow: 'hidden',
      }}>
        {showEval && <EvalBar fen={board.fen} visible />}
        <div style={{
          width:    'min(85vmin, calc(100vh - 220px))',
          maxWidth: 'min(85vmin, calc(100vh - 220px))',
          aspectRatio: '1 / 1',
          flexShrink: 0,
        }}>
          <ChessBoard
            onMount={board.mountChessground}
            nagMap={reviewNagMap}
            orientation={playerColor === 'black' ? 'black' : 'white'}
            style={{ width: '100%', height: '100%' }}
          />
        </div>
      </div>

      {/* Bottom: action buttons (in flow, below annotation) */}
      <div style={{ 
        display: 'flex', flexDirection: 'row', justifyContent: 'space-between', gap: 6,
        padding: '12px 16px 16px', flexShrink: 0,
      }}>
        {phase === 'prompt' && currentLine?.prompt && (
          <div style={{ 
            maxWidth: 180, padding: '6px 8px', background: T.bg2, 
            borderRadius: 5, border: `1px solid ${T.border}`,
            fontSize: '0.7rem', color: T.text2, lineHeight: 1.4,
          }}>
            {currentLine.prompt}
          </div>
        )}

        {phase === 'awaiting_move' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {isMoveCard(currentCard) && (currentCard as any).fsrsState.reps === 0 && (
              <div style={{
                color: T.accent, fontSize: '0.7rem', fontWeight: 700,
                background: T.accentDim, padding: '4px 8px', borderRadius: 5,
              }}>
                NEW
              </div>
            )}
            <div style={{ color: T.text3, fontSize: '0.7rem' }}>
              {playerColor === 'black' ? '♟ Play Black' : '♙ Play White'}
            </div>
          </div>
        )}

        {phase === 'wrong' && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ 
                display: 'flex', alignItems: 'center',
                color: T.danger, fontSize: '0.7rem', fontWeight: 700,
                background: T.dangerDim, padding: '4px 8px', borderRadius: 5,
              }}>
                WRONG - {(currentCard as MoveCard)?.expectedMoves.join(', ')}
              </div>
              <CopyFenButton fen={boardFen ?? ''} />
            </div>
            <MiniGradeButtons 
              autoPick={pendingAutoGrade?.rating} 
              manualPick={manualPick}
              onConfirm={() => { 
                const isOverride = manualPick !== undefined;
                const rating = manualPick ?? pendingAutoGrade?.rating ?? 3;
                safeGrade(rating, isOverride);
              }} 
            />
          </>
        )}

        {phase === 'correct' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{
              display: 'flex', alignItems: 'center',
              color: T.success, fontSize: '0.7rem', fontWeight: 700,
              background: T.successDim, padding: '4px 8px', borderRadius: 5,
            }}>
              CORRECT
            </div>
            <CopyFenButton fen={boardFen ?? ''} />
          </div>
        )}
        {phase === 'correct' && (
          <MiniGradeButtons 
            autoPick={pendingAutoGrade?.rating} 
            manualPick={manualPick}
            onConfirm={() => { 
              const isOverride = manualPick !== undefined;
              const rating = manualPick ?? pendingAutoGrade?.rating ?? 3;
              safeGrade(rating, isOverride);
            }} 
          />
        )}

        {phase === 'revealed' && (
          <CopyFenButton fen={boardFen ?? ''} />
        )}
        {phase === 'revealed' && (
          <MiniGradeButtons 
            autoPick={3} 
            manualPick={manualPick}
            onConfirm={() => { 
              const isOverride = manualPick !== undefined;
              const rating = manualPick ?? 3;
              safeGrade(rating, isOverride);
            }} 
          />
        )}
      </div>

      {/* Annotation note - ABOVE buttons in flow */}
      {hasNote && (
        <div style={{
          margin: '0 16px 8px', padding: '8px 12px',
          background: T.bg2, borderLeft: `3px solid ${T.accent}`,
          border: `1px solid ${T.border2}`, borderRadius: 7,
          fontSize: '0.9rem', color: T.text1, lineHeight: 1.5, flexShrink: 0,
        }}>
          {visibleAnnotation.note}
        </div>
      )}
    </div>
  );
}

// ── Sub-components ──────────────────────────────

function MiniGradeButtons({ autoPick, manualPick, onConfirm }: { 
  autoPick?: FSRSRating;
  manualPick?: FSRSRating;
  onConfirm: () => void;
}) {
  const getPick = () => manualPick ?? autoPick;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
      <div style={{ fontSize: '0.5rem', color: T.text3 }}>
        <kbd style={{ opacity: 0.5 }}>Space</kbd> accept · <kbd style={{ opacity: 0.5 }}>1-4</kbd> override
      </div>
      <div style={{ display: 'flex', gap: 2 }}>
        {([1, 2, 3, 4] as FSRSRating[]).map(r => {
          const isSelected = getPick() === r;
          const isAuto = autoPick === r;
          return (
            <button key={r} onClick={() => onConfirm()} style={{
              padding: '3px 6px', borderRadius: 3,
              border: `1px solid ${GRADE_COLORS[r]}`,
              background: isSelected ? GRADE_COLORS[r] : 'transparent',
              color: isSelected ? '#fff' : GRADE_COLORS[r], fontWeight: 700, fontSize: '0.6rem',
              cursor: 'pointer', fontFamily: 'inherit',
            }}>
              {GRADE_LABELS[r]}<kbd style={{ fontSize: '0.5rem', opacity: isAuto ? 0.7 : 0.4, marginLeft: 2 }}>{r}</kbd>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const backBtnStyle: React.CSSProperties = {
  background: 'none', border: 'none',
  color: T.text3, cursor: 'pointer', fontSize: '1.2rem', lineHeight: 1,
};

function Center({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: T.bg1 }}>
      {children}
    </div>
  );
}

function Done({ total, correct, wrong, onBack }: {
  total: number; correct: number; wrong: number; onBack: () => void;
}) {
  const pct   = total ? Math.round((correct / total) * 100) : 0;
  const color = pct >= 80 ? T.success : pct >= 50 ? T.warn : T.danger;
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', height: '100vh', background: T.bg1,
      color: T.text0, gap: 14, fontFamily: T.fontUi,
    }}>
      <div style={{ fontSize: '3rem' }}>♟</div>
      <h2 style={{ fontFamily: T.fontHeading, fontSize: '1.8rem', margin: 0 }}>Session complete</h2>
      <div style={{ fontSize: '3.5rem', fontWeight: 700, color }}>{pct}%</div>
      <div style={{ color: T.text3, fontSize: '0.9rem' }}>
        {correct} correct · {wrong} wrong · {total} total
        {total === 0 && ' · No cards were due'}
      </div>
      <button onClick={onBack} style={{
        marginTop: 12, padding: '10px 28px', borderRadius: 8,
        border: `1px solid ${T.border2}`, background: T.bg2,
        color: T.text1, fontSize: '0.9rem', cursor: 'pointer', fontFamily: 'inherit',
      }}>← Back</button>
    </div>
  );
}
