// ─────────────────────────────────────────────
//  ChessMemo · StudyEditor
//  Two-column: board left, config right.
//  Left panel: board, move list, controls, engine.
//  Right panel: Line Info, Annotation, or Variations tabs.
// ─────────────────────────────────────────────

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Chess } from 'chess.js';
import { getMoveCardsForLine, updateMoveCardAnnotation, useStore } from '../../store';
import { moveCardDB } from '../../db';
import { ChessBoard }  from '../board/ChessBoard';
import type { NagMap } from '../board/ChessBoard';
import { useChessBoard } from '../../hooks/useChessBoard';
import { AnnotationEditor, mergeDrawShapes } from './AnnotationEditor';
import { VariationTree } from './VariationTree';
import { engine } from '../../engine';
import { T, Btn, TextInput, Textarea } from '../ui';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Line, FEN, Annotation, MoveCard, Arrow } from '../../types';
import { emptyAnnotation } from '../../types';

interface StudyEditorProps {
  line:     Line;
  onSave:   (line: Line) => void;
  onCancel: () => void;
  onCreateVariation?: (moveIndex: number) => void;
}

export function StudyEditor({ line, onSave, onCancel, onCreateVariation }: StudyEditorProps) {
  const [editing,        setEditing]        = useState<Line>({ ...line });
  const [recording,      setRecording]      = useState(false);
  const [engineMoves,    setEngineMoves]    = useState<Array<{ uci: string; san: string; cp: number | null; mate: number | null }>>([]);
  const [moveCards,      setMoveCards]      = useState<MoveCard[]>([]);
  const [selectedIdx,    setSelectedIdx]    = useState<number | null>(null);
  const [localAnnot,     setLocalAnnot]     = useState<Annotation>(line.annotation);
  const [panel,          setPanel]          = useState<'meta' | 'annotation' | 'variations'>('meta');
  const [cardSelectMode, setCardSelectMode] = useState(false);
  const [setupMode,      setSetupMode]      = useState(false);
  const [setupFen,       setSetupFen]       = useState(line.startFen);
  const [contextMenu,    setContextMenu]    = useState<{ x: number; y: number; moveIndex: number } | null>(null);
  const [variationChildCount, setVariationChildCount] = useState(0);
  const engineShapesRef     = useRef<DrawShape[]>([]);
  const annotationShapesRef = useRef<DrawShape[]>([]);

  const { getChildren, deleteLine } = useStore();

  useEffect(() => {
    getChildren(line.id).then(children => setVariationChildCount(children.length));
  }, [line.id, getChildren]);

  const board = useChessBoard({
    initialFen:  setupMode ? setupFen : editing.startFen,
    mode:        setupMode ? 'setup' : (recording ? 'editor' : 'viewer'),
    orientation: editing.playerColor === 'black' ? 'black' : 'white',
    onMove: (san, fen) => {
      if (!recording) return;
      setEditing(prev => {
        const newMoves = [...prev.moves, san];
        setSelectedIdx(newMoves.length - 1);
        analyzePosition(fen);
        return { ...prev, moves: newMoves };
      });
    },
  });

  const applyCombinedShapes = useCallback(() => {
    board.setAutoShapes([...annotationShapesRef.current, ...engineShapesRef.current]);
  }, [board]);

  const nagMap = useMemo((): NagMap => {
    const map: NagMap = {};
    if (selectedIdx === null) return map;
    const chess = new Chess(editing.startFen);
    for (let i = 0; i < selectedIdx; i++) {
      try { chess.move(editing.moves[i]); } catch { return map; }
    }
    try {
      const result = chess.move(editing.moves[selectedIdx]);
      if (result) {
        const card = moveCards.find(c => c.moveIndex === selectedIdx);
        const nag = localAnnot.nag ?? card?.annotation?.nag;
        if (nag) {
          map[result.to] = nag;
        }
      }
    } catch {}
    return map;
  }, [editing.startFen, editing.moves, localAnnot, moveCards, selectedIdx]);

  useEffect(() => {
    let cancelled = false;
    const loadCards = async () => {
      if (!line.id) return;
      const cards = await getMoveCardsForLine(line.id);
      if (!cancelled) setMoveCards(cards);
    };
    loadCards();
    return () => { cancelled = true; };
  }, [line.id, line.moves?.length]);

  useEffect(() => {
    const card = moveCards.find(c => c.moveIndex === selectedIdx);
    const annot = selectedIdx === null
      ? editing.annotation
      : (card?.annotation ?? emptyAnnotation());
    setLocalAnnot({ ...annot, nag: annot.nag });
    annotationShapesRef.current = [
      ...annot.arrows.map(a => ({ orig: a.from as any, dest: a.to as any, brush: a.color })),
      ...annot.highlights.map(h => ({ orig: h.square as any, brush: h.color })),
    ];
    applyCombinedShapes();
  }, [selectedIdx, moveCards]);

  useEffect(() => {
    if (setupMode) return;
    const g    = new Chess(editing.startFen);
    const upTo = selectedIdx !== null ? selectedIdx + 1 : 0;
    for (let i = 0; i < upTo; i++) try { g.move(editing.moves[i]); } catch { break; }
    board.resetToFen(g.fen());
    analyzePosition(g.fen());
  }, [selectedIdx, setupMode]);

  const analyzePosition = useCallback(async (fen: FEN) => {
    setEngineMoves([]);
    const engineResults = await engine.getBestMoves(fen, 3, 18);
    if (!engineResults.length) return;

    const resolved: { uci: string; san: string; cp: number | null; mate: number | null }[] = [];
    const arrows: Arrow[] = [];
    const colors: Array<'green' | 'blue' | 'yellow'> = ['green', 'blue', 'yellow'];
    const widths = [10, 7, 4];

    engineResults.forEach((item, i) => {
      try {
        const g = new Chess(fen);
        const m = g.move({ from: item.uci.slice(0,2) as any, to: item.uci.slice(2,4) as any, promotion: (item.uci[4] || 'q') as any });
        if (m) {
          resolved.push({ uci: item.uci, san: m.san, cp: item.cp, mate: item.mate });
          arrows.push({ from: m.from, to: m.to, color: colors[i] ?? 'green' });
        }
      } catch { resolved.push({ uci: item.uci, san: item.uci, cp: item.cp, mate: item.mate }); }
    });

    setEngineMoves(resolved);
    engineShapesRef.current = arrows.map((a, i) => ({
      orig:      a.from as any,
      dest:      a.to   as any,
      brush:     a.color,
      modifiers: { lineWidth: widths[i] ?? 4 },
    }));
    applyCombinedShapes();
  }, [board, applyCombinedShapes]);

  const addEngineMove = (item: { uci: string; san: string }) => {
    if (!recording) setRecording(true);
    const success = board.playMove(item.san);
    if (!success) {
      const g = new Chess(board.fen);
      try {
        const m = g.move({ from: item.uci.slice(0,2) as any, to: item.uci.slice(2,4) as any, promotion: (item.uci[4]||'q') as any });
        if (m) board.playMove(m.san);
      } catch {}
    }
  };

  const handleAnnotChange = useCallback(async (ann: Annotation) => {
    setLocalAnnot(ann);
    annotationShapesRef.current = [
      ...ann.arrows.map(a => ({ orig: a.from as any, dest: a.to as any, brush: a.color })),
      ...ann.highlights.map(h => ({ orig: h.square as any, brush: h.color })),
    ];
    applyCombinedShapes();
    if (selectedIdx === null) {
      setEditing(p => ({ ...p, annotation: ann }));
    } else {
      let card = moveCards.find(c => c.moveIndex === selectedIdx);
      if (!card) {
        // Create card on-the-fly if it doesn't exist
        const { nanoid } = await import('nanoid');
        const newCard: MoveCard = {
          id: nanoid(),
          lineId: line.id,
          moveIndex: selectedIdx,
          expectedMoves: [editing.moves[selectedIdx]],
          annotation: ann,
          fsrsState: { due: 0, stability: 0, difficulty: 0, elapsedDays: 0, scheduledDays: 0, reps: 0, lapses: 0, state: 'new' },
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        await moveCardDB.put(newCard);
        setMoveCards(p => [...p, newCard]);
        card = newCard;
      }
      await updateMoveCardAnnotation(card.id, ann);
      setMoveCards(p => p.map(c => c.moveIndex === selectedIdx ? { ...c, annotation: ann } : c));
    }
  }, [applyCombinedShapes, selectedIdx, moveCards, line.id, editing.moves]);

  const handleBoardShapes = useCallback(async (shapes: DrawShape[]) => {
    const merged = mergeDrawShapes(localAnnot, shapes);
    setLocalAnnot(merged);
    annotationShapesRef.current = shapes;
    applyCombinedShapes();
    if (selectedIdx === null) {
      setEditing(p => ({ ...p, annotation: merged }));
    } else {
      const card = moveCards.find(c => c.moveIndex === selectedIdx);
      if (card) {
        await updateMoveCardAnnotation(card.id, merged);
        setMoveCards(p => p.map(c => c.moveIndex === selectedIdx ? { ...c, annotation: merged } : c));
      }
    }
  }, [localAnnot, applyCombinedShapes, selectedIdx, moveCards]);

  const undoLastMove = () => {
    setEditing(p => ({ ...p, moves: p.moves.slice(0, -1) }));
    board.undoMove();
    setSelectedIdx(prev => prev !== null && prev > 0 ? prev - 1 : null);
  };

  const clearMoves = () => {
    setEditing(p => ({ ...p, moves: [] }));
    board.resetToFen(editing.startFen);
    setSelectedIdx(null);
    setMoveCards([]);
  };

  const flipBoard = () => {
    const next = editing.playerColor === 'black' ? 'white' : 'black';
    setEditing(p => ({ ...p, playerColor: next }));
    board.setOrientation(next);
  };

  const excludedSet = useMemo(() => new Set(editing.excludedMoves ?? []), [editing.excludedMoves]);

  const cardCount = useMemo(() => {
    const excluded = new Set(editing.excludedMoves ?? []);
    return editing.moves.filter((_, i) => {
      if (excluded.has(i)) return false;
      if (editing.playerColor === 'both') return true;
      const isWhiteTurn = i % 2 === 0;
      return editing.playerColor === 'white' ? isWhiteTurn : !isWhiteTurn;
    }).length;
  }, [editing.moves, editing.excludedMoves, editing.playerColor]);

  const handleMoveChipClick = useCallback((i: number) => {
    if (cardSelectMode) {
      setEditing(p => {
        const next = [...(p.excludedMoves ?? [])];
        const idx = next.indexOf(i);
        if (idx !== -1) next.splice(idx, 1);
        else next.push(i);
        return { ...p, excludedMoves: next };
      });
    } else {
      setSelectedIdx(i);
      setPanel('annotation');
    }
  }, [cardSelectMode]);

  const handleMoveChipContextMenu = useCallback((e: React.MouseEvent, i: number) => {
    e.preventDefault();
    if (cardSelectMode || setupMode || recording) return;
    setContextMenu({ x: e.clientX, y: e.clientY, moveIndex: i });
  }, [cardSelectMode, setupMode, recording]);

  const handleCreateVariation = useCallback((moveIndex: number) => {
    setContextMenu(null);
    if (onCreateVariation) {
      onCreateVariation(moveIndex);
      return;
    }
    const chess = new Chess(editing.startFen);
    for (let i = 0; i <= moveIndex; i++) {  // include the branch move
      try { chess.move(editing.moves[i]); } catch { return; }
    }
    const branchFen = chess.fen();
    const newLine: Line = {
      id: crypto.randomUUID(),
      studyId: editing.studyId,
      deckId: editing.deckId,
      title: `${editing.title} — var. after move ${moveIndex + 1}`,
      prompt: '',
      startFen: branchFen,
      moves: [],
      playerColor: editing.playerColor, // inherit from parent
      excludedMoves: [],
      tags: [...editing.tags, 'variation'],
      annotation: emptyAnnotation(),
      parentId: editing.id,
      parentMoveIndex: moveIndex,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    onSave(newLine);
  }, [editing, onCreateVariation, onSave]);

  const startSetupMode = () => {
    setSetupMode(true);
    setSetupFen(editing.startFen);
    board.resetToFen(editing.startFen);
  };

  const applySetupFen = () => {
    const finalFen = board.getFen();
    setEditing(prev => ({ ...prev, startFen: finalFen, moves: [] }));
    setSetupMode(false);
    setSelectedIdx(null);
    setMoveCards([]);
    board.resetToFen(finalFen);
  };

  const cancelSetupMode = () => {
    setSetupMode(false);
    board.resetToFen(editing.startFen);
  };

  const pasteFen = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const parts = text.trim().split('/');
      if (parts.length >= 7) {
        const testChess = new Chess(text.trim());
        setSetupFen(testChess.fen());
        board.resetToFen(testChess.fen());
      }
    } catch {}
  };

  const resetToStart = () => {
    const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    setSetupFen(startFen);
    board.resetToFen(startFen);
  };

  const handleDeleteLine = async () => {
    if (variationChildCount > 0) {
      const msg = `This line has ${variationChildCount} child variation(s). Delete them too, or leave them as independent lines?`;
      if (window.confirm(msg + '\n\nOK = Delete variations too\nCancel = Leave them independent')) {
        await deleteLine(editing.id, true);
      } else {
        await deleteLine(editing.id, false);
      }
    } else {
      await deleteLine(editing.id);
    }
    onCancel();
  };

  const handleSave = async () => {
    onSave({ ...editing, updatedAt: Date.now() });
  };

  return (
    <div style={{
      display: 'grid', gridTemplateColumns: '1fr 340px',
      height: '100vh', overflow: 'hidden',
      background: T.bg1, color: T.text0, fontFamily: T.fontUi,
    }}>

      {/* ── Left: Board + tools ──────────────────── */}
      <div style={{
        display: 'flex', flexDirection: 'column',
        padding: '16px', gap: 10, overflow: 'hidden',
      }}>
        {/* Board */}
        <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ height: '100%', aspectRatio: '1 / 1' }}>
            <ChessBoard
              onMount={board.mountChessground}
              onShapesChange={handleBoardShapes}
              nagMap={nagMap}
              orientation={editing.playerColor === 'black' ? 'black' : 'white'}
              style={{ width: '100%', height: '100%' }}
            />
          </div>
        </div>

        {/* Setup mode banner */}
        {setupMode && (
          <div style={{
            background: T.accentDim, border: `1px solid ${T.accent}`, borderRadius: 8,
            padding: '8px 12px', display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0,
          }}>
            <span style={{ fontSize: '0.8rem', color: T.accent, flex: 1 }}>
              Setup mode — drag pieces or paste a FEN
            </span>
            <ToolBtn onClick={pasteFen}>Paste FEN</ToolBtn>
            <ToolBtn onClick={resetToStart}>Reset</ToolBtn>
            <ToolBtn onClick={cancelSetupMode}>Cancel</ToolBtn>
            <Btn variant="primary" onClick={applySetupFen} style={{ padding: '5px 14px', fontSize: '0.8rem' }}>
              Apply
            </Btn>
          </div>
        )}

        {/* Move list */}
        <div style={{
          background: T.bg2, border: `1px solid ${T.border}`, borderRadius: 8,
          padding: '8px', display: 'flex', flexWrap: 'wrap', gap: 3,
          maxHeight: 90, overflowY: 'auto', flexShrink: 0,
        }}>
          <MoveChip label="Start" isSelected={selectedIdx === null}
            hasAnnot={!!(editing.annotation.note || editing.annotation.arrows.length)}
            isExcluded={false}
            onClick={() => { setSelectedIdx(null); setPanel('annotation'); }}
            onContextMenu={(e) => { e.preventDefault(); if (!cardSelectMode && !recording && !setupMode) startSetupMode(); }}
          />
          {editing.moves.map((mv, i) => {
            const card = moveCards.find(c => c.moveIndex === i);
            return (
              <MoveChip key={i}
                label={`${i%2===0 ? `${Math.floor(i/2)+1}.` : ''}${mv}`}
                isSelected={selectedIdx === i}
                hasAnnot={!!(card?.annotation?.note || card?.annotation?.arrows?.length || card?.annotation?.nag)}
                nag={card?.annotation?.nag}
                isExcluded={excludedSet.has(i)}
                onClick={() => handleMoveChipClick(i)}
                onContextMenu={(e) => handleMoveChipContextMenu(e, i)}
              />
            );
          })}
          {editing.moves.length === 0 && (
            <span style={{ color: T.text3, fontSize: '0.8rem', padding: '3px 6px', alignSelf: 'center' }}>
              {recording ? 'Play moves on board…' : 'Click Record to add moves'}
            </span>
          )}
        </div>

        {/* Controls row */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', flexShrink: 0, alignItems: 'center' }}>
          {!setupMode && (
            <>
              <ToolBtn active={recording} onClick={() => setRecording(r => !r)}>
                {recording ? '⏹ Stop' : '⏺ Record'}
              </ToolBtn>
              <ToolBtn onClick={undoLastMove} disabled={editing.moves.length === 0}>← Undo</ToolBtn>
              <ToolBtn onClick={clearMoves}   disabled={editing.moves.length === 0}>✕ Clear</ToolBtn>
            </>
          )}
          <ToolBtn onClick={flipBoard}>⇅ Flip</ToolBtn>
          {!setupMode && (
            <ToolBtn active={cardSelectMode} onClick={() => setCardSelectMode(s => !s)}>
              {cardSelectMode ? '✓ Done' : '⊘ Cards'}
            </ToolBtn>
          )}
          {setupMode && (
            <ToolBtn onClick={cancelSetupMode}>✕ Exit Setup</ToolBtn>
          )}
          {cardSelectMode && (
            <span style={{ fontSize: '0.7rem', color: T.text3 }}>Tap moves to exclude/reinclude</span>
          )}
          {editing.moves.length > 0 && !setupMode && (
            <span style={{ marginLeft: 'auto', fontSize: '0.75rem', color: T.text3, alignSelf: 'center' }}>
              {cardCount} card{cardCount !== 1 ? 's' : ''}
            </span>
          )}
          {engineMoves.length > 0 && !setupMode && engineMoves.map((item, i) => {
            const rankColors = [T.success, T.accent, T.warn] as const;
            const evalText = item.mate !== null
              ? `M${item.mate}`
              : item.cp !== null
                ? `${(item.cp / 100).toFixed(1)}`
                : '';
            return (
              <button key={i} onClick={() => addEngineMove(item)} style={{
                padding: '4px 10px', borderRadius: 5,
                border: `2px solid ${rankColors[i] ?? T.border2}`,
                background: T.bg2, cursor: 'pointer', fontFamily: 'inherit',
                display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.8rem',
              }}>
                <span style={{
                  width: 8, height: 8, borderRadius: '50%',
                  background: rankColors[i] ?? T.text3, flexShrink: 0,
                }} />
                <span style={{ fontWeight: 700, fontFamily: T.fontMono, color: T.text1 }}>{item.san}</span>
                {evalText && (
                  <span style={{
                    fontSize: '0.7rem', fontWeight: 600, fontFamily: T.fontMono,
                    color: rankColors[i] ?? T.text3,
                  }}>{evalText}</span>
                )}
              </button>
            );
          })}
          <span style={{ marginLeft: 'auto', fontSize: '0.75rem', color: T.text3, alignSelf: 'center' }}>
            {editing.playerColor}
          </span>
        </div>
      </div>

      {/* ── Right: Meta / Annotation / Variations ── */}
      <div style={{
        background: T.bg0, borderLeft: `1px solid ${T.border}`,
        display: 'flex', flexDirection: 'column', overflow: 'hidden',
      }}>
        {/* Tabs */}
        <div style={{ display: 'flex', borderBottom: `1px solid ${T.border}`, flexShrink: 0 }}>
          {(['meta', 'annotation', 'variations'] as const).map(p => (
            <button key={p} onClick={() => setPanel(p)} style={{
              flex: 1, padding: '12px 0',
              background: panel === p ? T.bg2 : 'transparent',
              border: 'none', borderBottom: `2px solid ${panel === p ? T.accent : 'transparent'}`,
              color: panel === p ? T.text0 : T.text3,
              fontSize: '0.85rem', fontWeight: panel === p ? 600 : 400,
              cursor: 'pointer', fontFamily: 'inherit', textTransform: 'capitalize',
            }}>
              {p === 'meta' ? 'Line Info' : p === 'annotation'
                ? (selectedIdx === null ? 'Start Annot' : `Move ${selectedIdx+1}`)
                : `Variations${variationChildCount > 0 ? ` (${variationChildCount})` : ''}`}
            </button>
          ))}
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: 18 }}>
          {panel === 'meta' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <Field label="Title">
                <TextInput value={editing.title} onChange={t => setEditing(p => ({ ...p, title: t }))}
                  placeholder="e.g. Najdorf 6.Bg5 main line" />
              </Field>
              <Field label="Task prompt" hint="shown before card begins">
                <Textarea value={editing.prompt} onChange={v => setEditing(p => ({ ...p, prompt: v }))}
                  placeholder="Describe what the learner should do…" rows={3} />
              </Field>
              <Field label="Variation hint">
                <TextInput value={editing.variationHint ?? ''}
                  onChange={v => setEditing(p => ({ ...p, variationHint: v }))}
                  placeholder="e.g. 'play the engine top line'" />
              </Field>
              <Field label="You play as">
                <div style={{ display: 'flex', gap: 6 }}>
                  {(['white', 'black', 'both'] as const).map(c => (
                    <Toggler key={c} label={c} active={editing.playerColor === c}
                      onClick={() => setEditing(p => ({ ...p, playerColor: c }))} />
                  ))}
                </div>
              </Field>
              <Field label="Start FEN">
                <TextInput
                  value={editing.startFen}
                  onChange={v => setEditing(p => ({ ...p, startFen: v }))}
                  placeholder="FEN string"
                  style={{ fontSize: '0.7rem', fontFamily: 'monospace' }}
                />
              </Field>
              <div style={{ display: 'flex', gap: 10 }}>
                <Field label="ECO" style={{ flex: '0 0 80px' }}>
                  <TextInput value={editing.eco ?? ''} onChange={v => setEditing(p => ({ ...p, eco: v }))} placeholder="B90" />
                </Field>
                <Field label="Tags" style={{ flex: 1 }}>
                  <TextInput
                    value={editing.tags.join(', ')}
                    onChange={v => setEditing(p => ({ ...p, tags: v.split(',').map(t=>t.trim()).filter(Boolean) }))}
                    placeholder="sicilian, prep" />
                </Field>
              </div>
            </div>
          )}

          {panel === 'annotation' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {selectedIdx === null ? (
                <>
                  <div style={{
                    padding: '7px 10px', background: T.bg3, borderRadius: 6,
                    fontSize: '0.8rem', color: T.text3, lineHeight: 1.4,
                  }}>
                    Line introduction — shown before the first move.
                  </div>
                  <AnnotationEditor
                    annotation={localAnnot}
                    onChange={handleAnnotChange}
                  />
                </>
              ) : excludedSet.has(selectedIdx) ? (
                <button
                  onClick={() => { setSelectedIdx(null); setCardSelectMode(true); }}
                  style={{
                    padding: '12px', background: `${T.danger}22`, border: `1px solid ${T.danger}`, borderRadius: 6,
                    fontSize: '0.8rem', color: T.danger, lineHeight: 1.4, cursor: 'pointer', textAlign: 'left',
                    width: '100%', fontFamily: 'inherit',
                  }}
                >
                  Move {selectedIdx + 1} is excluded from cards.
                  <br /><br />
                  Tap here to go to cards mode and unexclude it.
                </button>
              ) : (
                <>
                  <div style={{
                    padding: '7px 10px', background: T.bg3, borderRadius: 6,
                    fontSize: '0.8rem', color: T.text3, lineHeight: 1.4,
                  }}>
                    Move <strong style={{ color: T.text1 }}>{editing.moves[selectedIdx]}</strong> annotation (move {selectedIdx+1})
                  </div>
                  <AnnotationEditor
                    annotation={localAnnot}
                    onChange={handleAnnotChange}
                  />
                </>
              )}
            </div>
          )}

          {panel === 'variations' && (
            <VariationTree
              rootLineId={editing.parentId || editing.id}
              currentLineId={editing.id}
              onSelect={(line) => onSave({ ...editing, ...line })}
            />
          )}
        </div>

        <div style={{
          borderTop: `1px solid ${T.border}`, padding: '14px 16px',
          display: 'flex', gap: 10, flexShrink: 0,
        }}>
          <Btn variant="ghost"   onClick={handleDeleteLine} style={{ flex: 0, justifyContent: 'center', color: T.danger }}>
            Delete
          </Btn>
          <Btn variant="ghost"   onClick={onCancel}  style={{ flex: 1, justifyContent: 'center' }}>Cancel</Btn>
          <Btn variant="primary" onClick={handleSave} style={{ flex: 2, justifyContent: 'center' }}>Save line</Btn>
        </div>
      </div>

      {/* Context menu overlay */}
      {contextMenu && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 999,
          }}
          onClick={() => setContextMenu(null)}
          onContextMenu={(e) => { e.preventDefault(); setContextMenu(null); }}
        >
          <div style={{
            position: 'fixed',
            left: contextMenu.x,
            top: contextMenu.y,
            background: T.bg0,
            border: `1px solid ${T.border}`,
            borderRadius: 8,
            boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
            padding: '4px 0',
            minWidth: 180,
            zIndex: 1000,
          }}>
            <button
              onClick={(e) => { e.stopPropagation(); handleCreateVariation(contextMenu.moveIndex); }}
              style={{
                width: '100%',
                padding: '8px 14px',
                background: 'transparent',
                border: 'none',
                color: T.text1,
                fontSize: '0.85rem',
                cursor: 'pointer',
                fontFamily: 'inherit',
                textAlign: 'left',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span style={{ color: T.accent, fontSize: '1rem' }}>⊕</span>
              Create variation from here
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Sub-components ──────────────────────────────

function MoveChip({ label, isSelected, hasAnnot, nag, isExcluded, onClick, onContextMenu }: {
  label: string; isSelected: boolean; hasAnnot?: boolean; nag?: string;
  isExcluded?: boolean; onClick: () => void; onContextMenu?: (e: React.MouseEvent) => void;
}) {
  return (
    <button
      onClick={onClick}
      onContextMenu={onContextMenu}
      style={{
        padding: '3px 9px', borderRadius: 5, position: 'relative',
        border: `1px solid ${isSelected ? T.accent : isExcluded ? T.danger : T.border2}`,
        background: isSelected ? T.accentDim : isExcluded ? `${T.danger}18` : T.bg3,
        color: isExcluded ? T.text3 : isSelected ? T.accent : T.text2,
        fontSize: '0.85rem', cursor: 'pointer', fontFamily: 'inherit',
        fontWeight: isSelected ? 600 : 400,
        textDecoration: isExcluded ? 'line-through' : 'none',
        opacity: isExcluded ? 0.6 : 1,
      }}
    >
      {label}
      {nag && !isExcluded && (
        <span style={{
          position: 'absolute', top: -5, right: -5,
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 14, height: 14, borderRadius: '50%',
          background: ({ '!': '#15781b', '?': '#882020', '!!': '#0a7a0a', '??': '#c0392b', '!?': '#b84800', '?!': '#e68f00' } as Record<string, string>)[nag] ?? '#666',
          color: '#fff',
          fontSize: 8, fontWeight: 800, lineHeight: 1, fontFamily: 'serif',
          boxShadow: '0 1px 2px rgba(0,0,0,0.4)',
        }}>{nag}</span>
      )}
      {hasAnnot && !isExcluded && (
        <span style={{
          position: 'absolute', top: 2, right: 2,
          width: 5, height: 5, borderRadius: '50%', background: T.accent,
        }} />
      )}
    </button>
  );
}

function Field({ label, hint, style, children }: {
  label: string; hint?: string; style?: React.CSSProperties; children: React.ReactNode;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, ...style }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span style={{ fontSize: '0.7rem', color: T.text3, textTransform: 'uppercase', letterSpacing: '0.07em' }}>{label}</span>
        {hint && <span style={{ fontSize: '0.7rem', color: T.text3 }}>{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function Toggler({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} style={{
      flex: 1, padding: '6px 0', borderRadius: 5,
      border: `1px solid ${active ? T.accent : T.border2}`,
      background: active ? T.accentDim : 'transparent',
      color: active ? T.accent : T.text3,
      fontSize: '0.8rem', cursor: 'pointer', fontFamily: 'inherit',
      textTransform: 'capitalize', fontWeight: active ? 600 : 400,
    }}>{label}</button>
  );
}

function ToolBtn({ children, onClick, active, disabled }: {
  children: React.ReactNode; onClick: () => void; active?: boolean; disabled?: boolean;
}) {
  return (
    <button onClick={onClick} disabled={disabled} style={{
      padding: '5px 12px', borderRadius: 5,
      border: `1px solid ${active ? T.danger : T.border2}`,
      background: active ? '#2a1212' : T.bg2,
      color: active ? T.danger : disabled ? T.text3 : T.text2,
      fontSize: '0.8rem', cursor: disabled ? 'not-allowed' : 'pointer',
      fontFamily: 'inherit', opacity: disabled ? 0.5 : 1, whiteSpace: 'nowrap',
    }}>{children}</button>
  );
}
