// ─────────────────────────────────────────────
//  ChessMemo · QuestionCardEditor
//  Creates / edits a QuestionCard:
//  - Choose position (FEN or play to it)
//  - Choose mode: show_position | play_last_n | play_full
//  - Write question + answer note
//  - Add annotation (shown after reveal)
// ─────────────────────────────────────────────

import { useState, useCallback, useEffect } from 'react';
import { Chess } from 'chess.js';
import { nanoid } from 'nanoid';
import { useChessBoard } from '../../hooks/useChessBoard';
import { ChessBoard } from '../board/ChessBoard';
import { AnnotationEditor, mergeDrawShapes } from './AnnotationEditor';
import type { DrawShape } from '@lichess-org/chessground/draw';
import { questionCardDB } from '../../db';
import { newFSRSState, emptyAnnotation } from '../../types';
import { T, Btn, TextInput, Textarea } from '../ui';
import type { QuestionCard, DeckID, StudyID, FEN, SAN, QuestionCardMode } from '../../types';

interface QuestionCardEditorProps {
  deckId: DeckID;
  studyId: StudyID;
  existing?: QuestionCard;   // for editing
  onSave: (card: QuestionCard) => void;
  onCancel: () => void;
}

const MODE_INFO: Record<QuestionCardMode, { label: string; desc: string }> = {
  show_position: {
    label: 'Show position',
    desc: 'Board freezes at the set FEN. Good for "what do you think of this position?"',
  },
  play_last_n: {
    label: 'Play last N moves',
    desc: 'Animates the last N moves before the question. Good for showing a sequence.',
  },
  play_full: {
    label: 'Play full sequence',
    desc: 'Animates all recorded moves then asks the question.',
  },
};

export function QuestionCardEditor({
  deckId, studyId, existing, onSave, onCancel,
}: QuestionCardEditorProps) {
  const isEdit = !!existing;
  const [mode,       setMode]       = useState<QuestionCardMode>(existing?.mode       ?? 'show_position');
  const [question,   setQuestion]   = useState(existing?.question   ?? '');
  const [answerNote, setAnswerNote] = useState(existing?.answerNote ?? '');
  const [lastN,      setLastN]      = useState(existing?.lastNMoves ?? 3);
  const [annotation, setAnnotation] = useState(existing?.annotation ?? emptyAnnotation());
  const [recording,  setRecording]  = useState(false);
  const [moves,      setMoves]      = useState<SAN[]>(existing?.moves ?? []);
  const [panel,      setPanel]      = useState<'board' | 'annotation'>('board');
  const [fenInput,   setFenInput]   = useState(existing?.fen ?? '');
  const [fenError,   setFenError]   = useState('');
  const [orientation, setOrientation] = useState<'white' | 'black'>('white');

  // Starting FEN (default = standard position)
  const startFen: FEN = existing?.fen
    ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  const board = useChessBoard({
    initialFen: startFen,
    mode: recording ? 'editor' : 'viewer',
    orientation,
    onMove: (san) => {
      if (!recording) return;
      setMoves(prev => [...prev, san]);
    },
  });

  // Sync annotation shapes to the board
  useEffect(() => {
    board.setAnnotationShapes(annotation.arrows, annotation.highlights);
  }, [annotation, board]);

  // Handle shapes drawn directly on the board
  const handleBoardShapes = useCallback((shapes: DrawShape[]) => {
    const merged = mergeDrawShapes(annotation, shapes);
    setAnnotation(merged);
  }, [annotation]);

  // ── FEN loading ───────────────────────────────

  const loadFen = useCallback(() => {
    setFenError('');
    try {
      new Chess(fenInput.trim()); // validates
      board.resetToFen(fenInput.trim());
      setMoves([]);
    } catch {
      setFenError('Invalid FEN string.');
    }
  }, [fenInput, board]);

  const undoLastMove = () => {
    setMoves(prev => prev.slice(0, -1));
    board.undoMove();
  };

  const clearMoves = () => {
    setMoves([]);
    board.resetToFen(startFen);
  };

  // ── Save ──────────────────────────────────────

  const handleSave = async () => {
    if (!question.trim()) return;
    const card: QuestionCard = {
      id: existing?.id ?? nanoid(),
      deckId,
      studyId,
      mode,
      fen: board.fen,
      moves,
      lastNMoves: mode === 'play_last_n' ? lastN : undefined,
      question: question.trim(),
      answerNote: answerNote.trim(),
      annotation,
      fsrsState: existing?.fsrsState ?? newFSRSState(),
      createdAt: existing?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
    };
    await questionCardDB.put(card);
    onSave(card);
  };

  // ─────────────────────────────────────────────
  //  Render
  // ─────────────────────────────────────────────

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: '1fr 360px',
      height: '100vh',
      background: T.bg1,
      color: T.text0,
      fontFamily: "'Inter', system-ui, sans-serif",
      overflow: 'hidden',
    }}>

      {/* ── Left: Board ────────────────────────── */}
      <div style={{
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', padding: '24px 20px', gap: 14, overflow: 'hidden',
      }}>
        <div style={{ width: '100%', maxWidth: 'min(600px, calc(100vw - 500px))', flexShrink: 0 }}>
          <ChessBoard onMount={board.mountChessground} onShapesChange={handleBoardShapes} />
        </div>

        {/* Mode info badge */}
        <div style={{
          width: '100%', maxWidth: 'min(600px, calc(100vw - 500px))',
          padding: '8px 12px',
          background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 7,
          fontSize: 12, color: T.text3, lineHeight: 1.5,
        }}>
          <strong style={{ color: T.text2 }}>{MODE_INFO[mode].label}</strong>
          {' — '}
          {MODE_INFO[mode].desc}
        </div>

        {/* Move sequence (for play modes) */}
        {(mode === 'play_last_n' || mode === 'play_full') && (
          <>
            <div style={{
              width: '100%', maxWidth: 'min(600px, calc(100vw - 500px))',
              background: T.bg2, border: `1px solid ${T.border}`,
              borderRadius: 8, padding: '8px 10px',
              display: 'flex', flexWrap: 'wrap', gap: 4,
              minHeight: 44, maxHeight: 120, overflowY: 'auto',
            }}>
              {moves.length === 0
                ? <span style={{ color: T.text3, fontSize: 12, alignSelf: 'center', padding: '0 4px' }}>
                    {recording ? 'Play moves on the board…' : 'Click Record to add moves'}
                  </span>
                : moves.map((m, i) => (
                  <span key={i} style={{
                    padding: '3px 8px', borderRadius: 5,
                    background: T.bg3, border: `1px solid ${T.border2}`,
                    fontSize: 12, color: T.text2,
                  }}>
                    {i % 2 === 0 && <span style={{ color: T.text3 }}>{Math.floor(i/2)+1}.</span>}
                    {m}
                  </span>
                ))
              }
            </div>

            <div style={{ display: 'flex', gap: 6, width: '100%', maxWidth: 'min(600px, calc(100vw - 500px))' }}>
              <ToolBtn active={recording} onClick={() => setRecording(r => !r)}>
                {recording ? '⏹ Stop' : '⏺ Record'}
              </ToolBtn>
              <ToolBtn onClick={undoLastMove} disabled={moves.length === 0}>← Undo</ToolBtn>
              <ToolBtn onClick={clearMoves} disabled={moves.length === 0}>✕ Clear</ToolBtn>
              <ToolBtn onClick={() => {
                const next = orientation === 'white' ? 'black' : 'white';
                setOrientation(next);
                board.setOrientation(next);
              }}>⇅ Flip</ToolBtn>
            </div>
          </>
        )}

        {/* FEN loader */}
        <div style={{ width: '100%', maxWidth: 480 }}>
          <div style={{ fontSize: 11, color: T.text3, marginBottom: 5, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
            Load position from FEN
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <TextInput
              value={fenInput}
              onChange={setFenInput}
              placeholder="Paste a FEN string…"
              style={{ fontFamily: 'monospace', fontSize: 11 }}
            />
            <Btn variant="ghost" onClick={loadFen} size="sm">Load</Btn>
          </div>
          {fenError && <div style={{ color: T.danger, fontSize: 12, marginTop: 4 }}>{fenError}</div>}
          <div style={{ fontSize: 11, color: T.text3, marginTop: 4 }}>
            Current: <code style={{ color: T.text2, fontSize: 10 }}>{board.fen.split(' ').slice(0,4).join(' ')}</code>
          </div>
        </div>
      </div>

      {/* ── Right: Config panel ─────────────────── */}
      <div style={{
        background: T.bg0, borderLeft: `1px solid ${T.border}`,
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
      }}>
        {/* Panel tabs */}
        <div style={{ display: 'flex', borderBottom: `1px solid ${T.border}`, flexShrink: 0 }}>
          {(['board', 'annotation'] as const).map(p => (
            <button
              key={p}
              onClick={() => setPanel(p)}
              style={{
                flex: 1, padding: '12px 0',
                background: panel === p ? T.bg2 : 'transparent',
                border: 'none',
                borderBottom: `2px solid ${panel === p ? T.accent : 'transparent'}`,
                color: panel === p ? T.text0 : T.text3,
                fontSize: 13, fontWeight: panel === p ? 600 : 400,
                cursor: 'pointer', fontFamily: 'inherit', textTransform: 'capitalize',
              }}
            >
              {p === 'board' ? 'Question' : 'Answer Annotation'}
            </button>
          ))}
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>
          {panel === 'board' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>

              {/* Mode */}
              <Field label="Card mode">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {(Object.keys(MODE_INFO) as QuestionCardMode[]).map(m => (
                    <button
                      key={m}
                      onClick={() => setMode(m)}
                      style={{
                        padding: '8px 12px', borderRadius: 6, textAlign: 'left',
                        border: `1px solid ${mode === m ? T.accent : T.border2}`,
                        background: mode === m ? T.accentDim : 'transparent',
                        color: mode === m ? T.accent : T.text3,
                        fontSize: 13, cursor: 'pointer', fontFamily: 'inherit',
                      }}
                    >
                      <div style={{ fontWeight: mode === m ? 700 : 400 }}>{MODE_INFO[m].label}</div>
                    </button>
                  ))}
                </div>
              </Field>

              {/* Last N moves input */}
              {mode === 'play_last_n' && (
                <Field label="Moves to animate">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <input
                      type="number"
                      min={1} max={20}
                      value={lastN}
                      onChange={e => setLastN(Math.max(1, parseInt(e.target.value) || 1))}
                      style={{
                        width: 64, padding: '7px 10px',
                        background: T.bg3, border: `1px solid ${T.border2}`,
                        borderRadius: 5, color: T.text0,
                        fontSize: 14, fontFamily: 'inherit', outline: 'none',
                      }}
                    />
                    <span style={{ color: T.text3, fontSize: 13 }}>
                      of {moves.length} recorded moves
                    </span>
                  </div>
                </Field>
              )}

              {/* Question */}
              <Field label="Question *">
                <Textarea
                  value={question}
                  onChange={setQuestion}
                  placeholder="e.g. Why was 15…Nxd4 a mistake? / What is the key idea here? / Evaluate this position."
                  rows={3}
                />
              </Field>

              {/* Answer note */}
              <Field label="Answer note">
                <Textarea
                  value={answerNote}
                  onChange={setAnswerNote}
                  placeholder="Revealed when the user flips the card. Explain the answer here."
                  rows={4}
                />
              </Field>

            </div>
          )}

          {panel === 'annotation' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{
                padding: '8px 12px', background: T.bg3, borderRadius: 6,
                fontSize: 12, color: T.text3, lineHeight: 1.5,
              }}>
                These arrows and notes are revealed <strong style={{ color: T.text2 }}>after</strong> the
                user flips the card — use them to visually explain your answer.
              </div>
              <AnnotationEditor
                annotation={annotation}
                onChange={setAnnotation}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{
          borderTop: `1px solid ${T.border}`,
          padding: 16, display: 'flex', gap: 10, flexShrink: 0,
        }}>
          <Btn variant="ghost" onClick={onCancel} style={{ flex: 1, justifyContent: 'center' }}>
            Cancel
          </Btn>
          <Btn
            variant="primary"
            onClick={handleSave}
            disabled={!question.trim()}
            style={{ flex: 2, justifyContent: 'center' }}
          >
            {isEdit ? 'Update card' : 'Save card'}
          </Btn>
        </div>
      </div>
    </div>
  );
}

// ── Helpers ───────────────────────────────────

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ fontSize: 11, color: T.text3, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
        {label}
      </div>
      {children}
    </div>
  );
}

function ToolBtn({ children, onClick, active, disabled }: {
  children: React.ReactNode; onClick: () => void; active?: boolean; disabled?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        padding: '6px 12px', borderRadius: 5,
        border: `1px solid ${active ? T.danger : T.border2}`,
        background: active ? '#2a1212' : T.bg2,
        color: active ? T.danger : disabled ? T.text3 : T.text2,
        fontSize: 12, cursor: disabled ? 'not-allowed' : 'pointer',
        fontFamily: 'inherit', opacity: disabled ? 0.5 : 1, whiteSpace: 'nowrap',
      }}
    >
      {children}
    </button>
  );
}
