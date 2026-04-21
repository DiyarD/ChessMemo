// ─────────────────────────────────────────────
//  ChessMemo · VariationTree
//  Recursive tree view for navigating between
//  a line and its child variations.
// ─────────────────────────────────────────────

import { useState, useEffect } from 'react';
import { useStore } from '../../store';
import type { Line, VariationTreeNode } from '../../types';
import { T } from '../ui';

interface VariationTreeProps {
  rootLineId: string;
  currentLineId: string;
  onSelect: (line: Line) => void;
}

export function VariationTree({ rootLineId, currentLineId, onSelect }: VariationTreeProps) {
  const [tree, setTree] = useState<VariationTreeNode | null>(null);
  const { getVariationTree, getParent } = useStore();
  const [parentLine, setParentLine] = useState<Line | undefined>(undefined);

  useEffect(() => {
    getVariationTree(rootLineId).then(setTree);
  }, [rootLineId, getVariationTree]);

  useEffect(() => {
    getParent(currentLineId).then(setParentLine);
  }, [currentLineId, getParent]);

  if (!tree) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {parentLine && (
        <button
          onClick={() => onSelect(parentLine)}
          style={{
            padding: '6px 10px',
            borderRadius: 6,
            border: `1px solid ${T.border}`,
            background: T.bg2,
            color: T.text2,
            fontSize: '0.8rem',
            cursor: 'pointer',
            fontFamily: 'inherit',
            textAlign: 'left',
          }}
        >
          ← Back to: {parentLine.title || 'Parent line'}
        </button>
      )}
      <TreeNode
        node={tree}
        currentLineId={currentLineId}
        depth={0}
        onSelect={onSelect}
      />
    </div>
  );
}

interface TreeNodeProps {
  node: VariationTreeNode;
  currentLineId: string;
  depth: number;
  onSelect: (line: Line) => void;
}

function TreeNode({ node, currentLineId, depth, onSelect }: TreeNodeProps) {
  const { moveCardCounts } = useStore();
  const isCurrent = node.line.id === currentLineId;
  const moveCount = node.line.moves.length;
  const cardCount = moveCardCounts[node.line.id] ?? 0;
  const hasChildren = node.children.length > 0;

  const label = node.line.parentId
    ? `Var. after move ${node.line.parentMoveIndex != null ? node.line.parentMoveIndex + 1 : '?'}`
    : node.line.title || 'Main line';

  return (
    <div style={{ marginLeft: depth > 0 ? 16 : 0 }}>
      <button
        onClick={() => onSelect(node.line)}
        style={{
          width: '100%',
          padding: '6px 10px',
          borderRadius: 6,
          border: `1px solid ${isCurrent ? T.accent : T.border}`,
          background: isCurrent ? T.accentDim : T.bg3,
          color: isCurrent ? T.accent : T.text2,
          fontSize: '0.8rem',
          cursor: 'pointer',
          fontFamily: 'inherit',
          textAlign: 'left',
          fontWeight: isCurrent ? 600 : 400,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        {hasChildren && <span style={{ color: T.text3, fontSize: '0.7rem' }}>▸</span>}
        {!hasChildren && <span style={{ width: 10 }} />}
        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {label}
        </span>
        <span style={{ color: T.text3, fontSize: '0.7rem', whiteSpace: 'nowrap' }}>
          {moveCount}m · {cardCount}c
        </span>
      </button>
      {hasChildren && (
        <div style={{ borderLeft: `1px solid ${T.border}`, marginLeft: 8, paddingLeft: 0, marginTop: 4 }}>
          {node.children.map(child => (
            <TreeNode
              key={child.line.id}
              node={child}
              currentLineId={currentLineId}
              depth={depth + 1}
              onSelect={onSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
}
