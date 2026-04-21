// ─────────────────────────────────────────────
//  ChessMemo · useReviewSession
// ─────────────────────────────────────────────

import { useEffect, useCallback, useState, useRef } from 'react';
import { Chess } from 'chess.js';
import { useStore } from '../store';
import type {
  MoveCard, QuestionCard, AnyCard,
  FSRSRating, SAN, FEN, DeckID, Annotation, Color,
} from '../types';
import { isMoveCard, isQuestionCard, emptyAnnotation } from '../types';

export type ReviewPhase =
  | 'loading'
  | 'prompt'
  | 'awaiting_move'
  | 'correct'
  | 'wrong'
  | 'question'
  | 'revealed'
  | 'done';

export function useReviewSession(options: { deckId?: DeckID } = {}) {
  const {
    queue, currentIndex,
    loadDueCards, startMoveTimer, submitMove, applyRating,
    pendingAutoGrade, dismissAutoGrade,
    lines, decks, sessionResults,
  } = useStore();

  const [phase,             setPhase]             = useState<ReviewPhase>('loading');
  const [boardFen,          setBoardFen]          = useState<FEN>(
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  );
  const [revealFen,         setRevealFen]         = useState<FEN | null>(null);
  const [visibleAnnotation, setVisibleAnnotation] = useState<Annotation>(emptyAnnotation());

  const chessRef = useRef(new Chess());

  // ── DERIVED VALUES — declared before any callbacks ──

  const currentCard: AnyCard | null = queue[currentIndex] ?? null;

  const currentLine = isMoveCard(currentCard)
    ? lines.find(l => l.id === (currentCard as MoveCard).lineId)
    : undefined;

  const currentDeck = currentLine
    ? decks.find(d => d.id === currentLine.deckId)
    : undefined;

  const playerColor: Color = (() => {
    if (!isMoveCard(currentCard)) return currentLine?.playerColor ?? 'white';
    const linePc = currentLine?.playerColor ?? 'white';
    if (linePc === 'both') {
      return chessRef.current.turn() === 'w' ? 'white' : 'black';
    }
    return linePc;
  })();

  console.log('[DEBUG useReviewSession]', {
    currentCardMoveIndex: isMoveCard(currentCard) ? (currentCard as MoveCard).moveIndex : null,
    currentLinePlayerColor: currentLine?.playerColor,
    computedPlayerColor: playerColor,
  });

  // ── Card setup ───────────────────────────────────────

  const setupCard = useCallback((card: AnyCard) => {
    setRevealFen(null);
    setVisibleAnnotation(emptyAnnotation());

    if (isMoveCard(card)) {
      const mc   = card as MoveCard;
      const line = useStore.getState().lines.find(l => l.id === mc.lineId);
      if (!line) return;
      const g = new Chess(line.startFen);
      for (let i = 0; i < mc.moveIndex; i++) {
        try { g.move(line.moves[i]); } catch { break; }
      }
      chessRef.current = g;
      setBoardFen(g.fen());
      if (mc.annotation?.reveal === 'before') setVisibleAnnotation(mc.annotation);
      setPhase('prompt');
    } else if (isQuestionCard(card)) {
      const qc = card as QuestionCard;
      chessRef.current = new Chess(qc.fen);
      setBoardFen(qc.fen);
      setPhase('question');
    }
  }, []);

  // ── Load on mount ────────────────────────────────────

  useEffect(() => {
    loadDueCards(options.deckId).then(() => {
      const s = useStore.getState();
      if (s.queue.length === 0) setPhase('done');
    });
  }, []); // eslint-disable-line

  // ── React to queue/index changes ─────────────────────

  useEffect(() => {
    const s    = useStore.getState();
    const card = s.queue[s.currentIndex];
    if (!card) {
      if (s.currentIndex > 0 || (s.queue.length === 0 && phase !== 'loading')) setPhase('done');
      return;
    }
    setupCard(card);
  }, [currentIndex, queue.length]); // eslint-disable-line

  // ── Actions ──────────────────────────────────────────

  const beginCard = useCallback(() => {
    if (!isMoveCard(currentCard)) return;
    startMoveTimer();
    setPhase('awaiting_move');
  }, [currentCard, startMoveTimer]);

  const handleUserMove = useCallback((san: SAN, fen: FEN) => {
    if (phase !== 'awaiting_move' || !isMoveCard(currentCard)) return;
    const mc      = currentCard as MoveCard;
    const correct = mc.expectedMoves.includes(san);
    submitMove(correct);

    if (correct) {
      setBoardFen(fen);
      if (mc.annotation?.reveal === 'after') setVisibleAnnotation(mc.annotation);
      setPhase('correct');
    } else {
      const corrFen = (() => {
        const g = new Chess(chessRef.current.fen());
        try { g.move(mc.expectedMoves[0]); return g.fen(); }
        catch { return chessRef.current.fen(); }
      })();
      setRevealFen(corrFen);

      const baseAnnot = mc.annotation?.reveal === 'after'
        ? { ...mc.annotation }
        : emptyAnnotation();
      const correctArrow = buildCorrectMoveArrow(chessRef.current.fen(), mc.expectedMoves[0]);
      setVisibleAnnotation({
        ...baseAnnot,
        arrows: [...(baseAnnot.arrows ?? []), ...(correctArrow ? [correctArrow] : [])],
      });
      setPhase('wrong');
    }
  }, [phase, currentCard, submitMove]);

  const revealQuestion = useCallback(() => {
    if (isQuestionCard(currentCard)) {
      const qc = currentCard as QuestionCard;
      if (qc.annotation) setVisibleAnnotation(qc.annotation);
    }
    setPhase('revealed');
  }, [currentCard]);

  const grade = useCallback(async (rating: FSRSRating, override = false) => {
    await applyRating(rating, override);
  }, [applyRating]);

  const correct = sessionResults.filter(r => r.rating >= 3).length;
  const wrong   = sessionResults.filter(r => r.rating  < 2).length;

  return {
    phase, currentCard, currentLine, currentDeck,
    playerColor, boardFen, revealFen,
    visibleAnnotation, pendingAutoGrade,
    totalDue:  queue.length,
    remaining: Math.max(0, queue.length - currentIndex),
    correct, wrong,
    beginCard, handleUserMove, revealQuestion, grade, dismissAutoGrade,
  };
}

// ── Helper ──────────────────────────────────────────────

import type { Arrow } from '../types';
function buildCorrectMoveArrow(fen: string, san: string): Arrow | null {
  try {
    const g = new Chess(fen);
    const m = g.move(san);
    return m ? { from: m.from, to: m.to, color: 'green' } : null;
  } catch { return null; }
}
