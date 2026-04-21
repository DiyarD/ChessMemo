// ─────────────────────────────────────────────
//  ChessMemo · EditorPage
//  Route: /editor/:lineId
//  Route: /editor/new/:deckId
//  Loads line from store, saves back, navigates.
// ─────────────────────────────────────────────

import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useStore } from '../store';
import { StudyEditor } from '../components/study/StudyEditor';
import { Spinner, T } from '../components/ui';
import type { Line } from '../types';
import { Chess } from 'chess.js';

export function EditorPage() {
  const { lineId, deckId } = useParams<{ lineId?: string; deckId?: string }>();
  const navigate = useNavigate();
  const { lines, decks, loadStudies, createLine, updateLine } = useStore();

  const [line, setLine] = useState<Line | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      if (lines.length === 0) await loadStudies();

      if (lineId && lineId !== 'new') {
        const found = useStore.getState().lines.find(l => l.id === lineId);
        if (found) {
          setLine(found);
        } else {
          navigate('/library');
          return;
        }
      } else if (deckId) {
        const deck = useStore.getState().decks.find(d => d.id === deckId);
        if (!deck) { navigate('/library'); return; }
        const newLine = await createLine(deck.id, deck.studyId);
        setLine(newLine);
      } else {
        navigate('/library');
        return;
      }
      setLoading(false);
    };
    init();
  }, [lineId, deckId]);

  const handleSave = useCallback(async (updated: Line) => {
    await updateLine(updated);
    setLine(updated);
    if (!updated.parentId) {
      const deck = decks.find(d => d.id === updated.deckId);
      navigate(deck ? `/library?studyId=${deck.studyId}` : '/library');
    }
  }, [decks, updateLine, navigate]);

  const handleCreateVariation = useCallback(async (moveIndex: number) => {
    if (!line) return;
    const chess = new Chess(line.startFen);
    for (let i = 0; i <= moveIndex; i++) {
      try { chess.move(line.moves[i]); } catch { return; }
    }
    const branchFen = chess.fen();
    const newLine: Line = {
      id: crypto.randomUUID(),
      studyId: line.studyId,
      deckId: line.deckId,
      title: `${line.title} — var. after move ${moveIndex + 1}`,
      prompt: '',
      startFen: branchFen,
      moves: [],
      playerColor: line.playerColor, // inherit from parent
      excludedMoves: [],
      tags: [...line.tags, 'variation'],
      annotation: { arrows: [], highlights: [], note: '', showEngineEval: false, reveal: 'after' },
      parentId: line.id,
      parentMoveIndex: moveIndex,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await updateLine(newLine);
    setLine(newLine);
    setLine(newLine);
  }, [line, updateLine, setLine]);

  const handleCancel = () => {
    navigate(-1);
  };

  if (loading || !line) {
    return (
      <div style={{
        height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: T.bg1,
      }}>
        <Spinner size={32} />
      </div>
    );
  }

  return (
    <StudyEditor
      key={line?.id}
      line={line!}
      onSave={handleSave}
      onCancel={handleCancel}
      onCreateVariation={handleCreateVariation}
    />
  );
}
