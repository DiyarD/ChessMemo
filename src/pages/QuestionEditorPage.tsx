// ─────────────────────────────────────────────
//  ChessMemo · QuestionEditorPage
//  Route: /editor/question/:deckId
//  Route: /editor/question/edit/:cardId   (future)
// ─────────────────────────────────────────────

import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useStore } from '../store';
import { QuestionCardEditor } from '../components/study/QuestionCardEditor';
import { Spinner, T } from '../components/ui';

export function QuestionEditorPage() {
  const { deckId } = useParams<{ deckId: string }>();
  const navigate   = useNavigate();
  const { decks, loadStudies } = useStore();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      if (!useStore.getState().decks.length) await loadStudies();
      setLoading(false);
    };
    init();
  }, []);

  const deck = decks.find(d => d.id === deckId);

  if (loading) {
    return (
      <div style={{
        height: '100vh', display: 'flex',
        alignItems: 'center', justifyContent: 'center',
        background: T.bg1,
      }}>
        <Spinner size={32} />
      </div>
    );
  }

  if (!deck) {
    navigate('/library');
    return null;
  }

  const handleSave = () => {
    navigate(`/library?studyId=${deck.studyId}`);
  };

  return (
    <QuestionCardEditor
      deckId={deck.id}
      studyId={deck.studyId}
      onSave={handleSave}
      onCancel={() => navigate(-1)}
    />
  );
}
