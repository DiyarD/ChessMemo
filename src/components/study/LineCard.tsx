// ─────────────────────────────────────────────
//  ChessMemo · LineCard
//  Single line entry in the deck panel.
//  Shows title, move count, due count, tags,
//  and inline actions.
// ─────────────────────────────────────────────

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { InlineEdit, Badge, IconBtn, ConfirmDialog, T } from '../ui';
import { useStore } from '../../store';
import type { Line } from '../../types';

interface LineCardProps {
  line: Line;
}

export function LineCard({ line }: LineCardProps) {
  const navigate = useNavigate();
  const { updateLine, deleteLine, duplicateLine, moveCardCounts, dueCardCounts } = useStore();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [hover, setHover] = useState(false);

  const totalCards = moveCardCounts[line.id] ?? 0;
  const dueCards   = dueCardCounts[line.id] ?? 0;

  const handleRename = (title: string) => updateLine({ ...line, title });

  return (
    <>
      <div
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '9px 12px',
          borderRadius: 7,
          background: hover ? T.bg3 : 'transparent',
          border: `1px solid ${hover ? T.border2 : 'transparent'}`,
          transition: 'background 0.12s, border-color 0.12s',
          cursor: 'default',
        }}
      >
        {/* Move indicator dot */}
        <div style={{
          width: 8, height: 8, borderRadius: '50%', flexShrink: 0,
          background: dueCards > 0 ? T.accent : totalCards > 0 ? T.success : T.text3,
        }} />

        {/* Title */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <InlineEdit
            value={line.title}
            onSave={handleRename}
            placeholder="Untitled line"
            style={{ fontSize: 13, color: T.text1, fontWeight: 500 }}
          />
          {line.prompt && (
            <div style={{
              fontSize: 11, color: T.text3, marginTop: 2,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            }}>
              {line.prompt}
            </div>
          )}
        </div>

        {/* Tags */}
        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
          {line.eco && <Badge variant="accent">{line.eco}</Badge>}
          {line.playerColor !== 'white' && (
            <Badge variant="muted">{line.playerColor === 'black' ? '♟' : '⇅'}</Badge>
          )}
          {line.tags.slice(0, 2).map(t => (
            <Badge key={t} variant="default">{t}</Badge>
          ))}
        </div>

        {/* Stats */}
        <div style={{ display: 'flex', gap: 8, fontSize: 12, color: T.text3, flexShrink: 0, minWidth: 80, justifyContent: 'flex-end' }}>
          {dueCards > 0 && (
            <span style={{ color: T.accent, fontWeight: 700 }}>{dueCards} due</span>
          )}
          <span>{line.moves.length} moves</span>
        </div>

        {/* Actions — visible on hover */}
        <div style={{
          display: 'flex', gap: 2, flexShrink: 0,
          opacity: hover ? 1 : 0, transition: 'opacity 0.12s',
        }}>
          <IconBtn
            icon="✎"
            onClick={() => navigate(`/editor/${line.id}`)}
            title="Edit line"
          />
          <IconBtn
            icon="⧉"
            onClick={() => duplicateLine(line.id)}
            title="Duplicate"
          />
          <IconBtn
            icon="✕"
            onClick={() => setConfirmDelete(true)}
            title="Delete"
            danger
          />
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete line"
        message={`Delete "${line.title}"? This will also delete all ${totalCards} associated cards and their review history.`}
        confirmLabel="Delete"
        danger
        onConfirm={() => { deleteLine(line.id); setConfirmDelete(false); }}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
