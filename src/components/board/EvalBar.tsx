// ─────────────────────────────────────────────
//  ChessMemo · EvalBar Component
// ─────────────────────────────────────────────

import { useEffect, useState } from 'react';
import { engine } from '../../engine';
import type { FEN, EngineEval } from '../../types';

interface EvalBarProps {
  fen: FEN;
  visible: boolean;
  orientation?: 'white' | 'black';
}

export function EvalBar({ fen, visible, orientation = 'white' }: EvalBarProps) {
  const [eval_, setEval] = useState<Partial<EngineEval> | null>(null);

  useEffect(() => {
    if (!visible) return;
    const stop = engine.startStreaming(fen, setEval, 18);
    return stop;
  }, [fen, visible]);

  if (!visible || !eval_?.score) return null;

  const { type, value } = eval_.score;
  // Convert to white-advantage 0–1 scale
  let whiteAdv = 0.5;
  if (type === 'cp') {
    whiteAdv = 1 / (1 + Math.exp(-value / 400));
  } else if (type === 'mate') {
    whiteAdv = value > 0 ? 1 : 0;
  }

  const topPct = orientation === 'white' ? (1 - whiteAdv) * 100 : whiteAdv * 100;
  const scoreText = type === 'cp'
    ? (value / 100).toFixed(1)
    : `M${Math.abs(value)}`;

  return (
    <div className="eval-bar" style={{
      width: 14,
      height: '100%',
      background: '#1a1a1a',
      borderRadius: 4,
      position: 'relative',
      overflow: 'hidden',
      flexShrink: 0,
    }}>
      <div style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: `${topPct}%`,
        background: '#111',
        transition: 'height 0.4s ease',
      }} />
      <div style={{
        position: 'absolute',
        bottom: topPct < 50 ? 'auto' : 2,
        top: topPct < 50 ? 2 : 'auto',
        left: 0,
        right: 0,
        textAlign: 'center',
        fontSize: 9,
        color: topPct < 50 ? '#eee' : '#222',
        fontWeight: 700,
        fontVariantNumeric: 'tabular-nums',
      }}>
        {scoreText}
      </div>
    </div>
  );
}
