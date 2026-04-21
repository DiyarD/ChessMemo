// ─────────────────────────────────────────────
//  ChessMemo · DeckPanel
//  Collapsible deck with lines, question cards,
//  settings, and import actions.
// ─────────────────────────────────────────────

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { InlineEdit, Btn, IconBtn, Badge, ConfirmDialog, EmptyState, T } from '../ui';
import { LineCard } from './LineCard';
import { PGNImportModal } from './PGNImportModal';
import { DeckSettingsModal } from './DeckSettingsModal';
import { useStore } from '../../store';
import type { Deck } from '../../types';

interface DeckPanelProps {
  deck: Deck;
  defaultOpen?: boolean;
}

export function DeckPanel({ deck, defaultOpen = true }: DeckPanelProps) {
  const navigate = useNavigate();
  const { lines, createLine, updateDeck, deleteDeck, dueCardCounts, moveCardCounts } = useStore();
  const [open,          setOpen]          = useState(defaultOpen);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showImport,    setShowImport]    = useState(false);
  const [showSettings,  setShowSettings]  = useState(false);

  const deckLines = lines.filter(l => l.deckId === deck.id);
  const totalCards = deckLines.reduce((s, l) => s + (moveCardCounts[l.id] ?? 0), 0);
  const dueCards   = deckLines.reduce((s, l) => s + (dueCardCounts[l.id] ?? 0), 0);

  const handleAddLine = async () => {
    const line = await createLine(deck.id, deck.studyId);
    navigate(`/editor/${line.id}`);
  };

  const handleAddQuestion = () => {
    navigate(`/editor/question/${deck.id}`);
  };

  return (
    <>
      <div style={{
        background: T.bg2,
        border: `1px solid ${T.border}`,
        borderRadius: 10,
        overflow: 'hidden',
      }}>
        {/* ── Header ─────────────────────────── */}
        <div
          style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '12px 16px',
            borderBottom: open ? `1px solid ${T.border}` : 'none',
            cursor: 'pointer', userSelect: 'none',
          }}
          onClick={() => setOpen(o => !o)}
        >
          <span style={{
            color: T.text3, fontSize: 10,
            transition: 'transform 0.2s',
            transform: open ? 'rotate(90deg)' : 'rotate(0deg)',
            flexShrink: 0, display: 'inline-block',
          }}>▶</span>

          <InlineEdit
            value={deck.name}
            onSave={(name) => updateDeck({ ...deck, name })}
            style={{ fontSize: 15, fontWeight: 700, color: T.text0 }}
            inputStyle={{ fontSize: 15, fontWeight: 700 }}
          />

          <div style={{ display: 'flex', gap: 8, marginLeft: 4, alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: T.text3 }}>{deckLines.length} lines · {totalCards} cards</span>
            {dueCards > 0 && <Badge variant="accent">{dueCards} due</Badge>}
          </div>

          <div
            style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}
            onClick={e => e.stopPropagation()}
          >
            {dueCards > 0 && (
              <Btn size="sm" variant="primary" onClick={() => navigate(`/review?deckId=${deck.id}`)}>
                Review
              </Btn>
            )}
            <Btn size="sm" variant="ghost" onClick={() => setShowImport(true)}>Import PGN</Btn>
            <Btn size="sm" variant="ghost" onClick={handleAddLine}>+ Line</Btn>
            <Btn size="sm" variant="subtle" onClick={handleAddQuestion} title="Add a question card">
              + Q
            </Btn>
            <IconBtn icon="⚙" onClick={() => setShowSettings(true)} title="Deck settings" />
            <IconBtn icon="✕" onClick={() => setConfirmDelete(true)} danger title="Delete deck" />
          </div>
        </div>

        {/* ── Lines ──────────────────────────── */}
        {open && (
          <div style={{ padding: '8px 8px' }}>
            {deckLines.length === 0 ? (
              <EmptyState
                icon="♟"
                title="No lines yet"
                sub="Add a move-sequence line, a question card, or import a PGN."
                action={
                  <div style={{ display: 'flex', gap: 8 }}>
                    <Btn size="sm" variant="primary" onClick={handleAddLine}>+ Line</Btn>
                    <Btn size="sm" variant="subtle" onClick={handleAddQuestion}>+ Question</Btn>
                    <Btn size="sm" variant="ghost" onClick={() => setShowImport(true)}>Import PGN</Btn>
                  </div>
                }
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {deckLines.map(line => (
                  <LineCard key={line.id} line={line} />
                ))}
                <div style={{ padding: '8px 12px 4px', display: 'flex', gap: 6 }}>
                  <Btn size="sm" variant="subtle" onClick={handleAddLine} style={{ flex: 1, justifyContent: 'center' }}>
                    + Line
                  </Btn>
                  <Btn size="sm" variant="subtle" onClick={handleAddQuestion} style={{ flex: 1, justifyContent: 'center' }}>
                    + Question card
                  </Btn>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete deck"
        message={`Delete "${deck.name}" and all ${deckLines.length} lines? This cannot be undone.`}
        confirmLabel="Delete deck"
        danger
        onConfirm={() => { deleteDeck(deck.id); setConfirmDelete(false); }}
        onCancel={() => setConfirmDelete(false)}
      />

      <PGNImportModal
        open={showImport}
        onClose={() => setShowImport(false)}
        defaultDeckId={deck.id}
        defaultStudyId={deck.studyId}
      />

      <DeckSettingsModal
        deck={deck}
        open={showSettings}
        onClose={() => setShowSettings(false)}
      />
    </>
  );
}
