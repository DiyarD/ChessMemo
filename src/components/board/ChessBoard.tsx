// ─────────────────────────────────────────────
//  ChessMemo · ChessBoard
//  Thin React wrapper around @lichess-org/chessground.
//  onShapesChange fires via drawable.onChange when the
//  user draws or erases shapes by right-click dragging.
//  nagMap renders NAG symbols (!, ?, !!, ??, !?, ?!)
//  as circular color-coded chips over the pieces.
// ─────────────────────────────────────────────

import { useEffect, useRef, useMemo } from 'react';
import { Chessground } from '@lichess-org/chessground';
import type { Api }       from '@lichess-org/chessground/api';
import type { Config }    from '@lichess-org/chessground/config';
import type { DrawShape } from '@lichess-org/chessground/draw';
import '@lichess-org/chessground/assets/chessground.base.css';
import '@lichess-org/chessground/assets/chessground.brown.css';
import '@lichess-org/chessground/assets/chessground.cburnett.css';

/** Square → NAG symbol mapping, e.g. { e4: '!', d5: '?!' } */
export type NagMap = Record<string, string>;

interface ChessBoardProps {
  onMount?:        (api: Api) => void;
  /** Fired when the user draws/erases shapes by right-click dragging */
  onShapesChange?: (shapes: DrawShape[]) => void;
  style?:          React.CSSProperties;
  className?:      string;
  /** NAG symbols to display over pieces */
  nagMap?:         NagMap;
  /** Board orientation for NAG badge positioning */
  orientation?:    'white' | 'black';
}

// Square → CSS percentage position on the board.
// Keys are always from white's perspective; we flip based on orientation.
const SQ_FILE: Record<string, number> = {};
const SQ_RANK: Record<string, number> = {};
'abcdefgh'.split('').forEach((f, i) => { SQ_FILE[f] = i; });
'12345678'.split('').forEach((r, i) => { SQ_RANK[r] = i; });

const NAG_COLORS: Record<string, { bg: string; text: string }> = {
  '!':  { bg: '#15781b', text: '#fff' },
  '?':  { bg: '#882020', text: '#fff' },
  '!!': { bg: '#0a7a0a', text: '#fff' },
  '??': { bg: '#c0392b', text: '#fff' },
  '!?': { bg: '#b84800', text: '#fff' },
  '?!': { bg: '#e68f00', text: '#fff' },
};

function NagBadges({ nagMap, orientation }: { nagMap?: NagMap; orientation: 'white' | 'black' }) {
  const badges = useMemo(() => {
    if (!nagMap) return null;
    const entries = Object.entries(nagMap);
    if (!entries.length) return null;

    return entries.map(([sq, nag]) => {
      const fileIdx = SQ_FILE[sq[0]] ?? 0;
      const rankIdx = SQ_RANK[sq[1]] ?? 0;
      const leftPct = orientation === 'white'
        ? (fileIdx / 8) * 100
        : ((7 - fileIdx) / 8) * 100;
      const topPct = orientation === 'white'
        ? ((7 - rankIdx) / 8) * 100
        : (rankIdx / 8) * 100;

      const colors = NAG_COLORS[nag] ?? { bg: '#666', text: '#fff' };

      return (
        <div key={sq} style={{
          position: 'absolute',
          left: `${leftPct}%`,
          top: `${topPct}%`,
          width: '12.5%',
          height: '12.5%',
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'flex-end',
          pointerEvents: 'none',
          zIndex: 10,
          padding: '3px',
        }}>
          <span style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: 'clamp(16px, 2.5vmin, 22px)',
            height: 'clamp(16px, 2.5vmin, 22px)',
            borderRadius: '50%',
            background: colors.bg,
            color: colors.text,
            fontSize: 'clamp(9px, 1.4vmin, 13px)',
            fontWeight: 800,
            lineHeight: 1,
            fontFamily: 'serif',
            boxShadow: '0 1px 3px rgba(0,0,0,0.5)',
          }}>{nag}</span>
        </div>
      );
    });
  }, [nagMap, orientation]);

  return <>{badges}</>;
}

export function ChessBoard({ onMount, onShapesChange, style, className, nagMap, orientation = 'white' }: ChessBoardProps) {
  const boardRef         = useRef<HTMLDivElement>(null);
  const apiRef           = useRef<Api | null>(null);
  const onShapesRef      = useRef(onShapesChange);
  const onMountRef       = useRef(onMount);

  useEffect(() => { onShapesRef.current = onShapesChange; }, [onShapesChange]);
  useEffect(() => { onMountRef.current  = onMount;        }, [onMount]);

  useEffect(() => {
    if (!boardRef.current) return;
    const api = Chessground(boardRef.current, {
      animation:  { enabled: true, duration: 180 },
      highlight:  { lastMove: true, check: true },
      drawable: {
        enabled:  true,
        visible:  true,
        defaultSnapToValidMove: true,
        onChange: (shapes: DrawShape[]) => onShapesRef.current?.(shapes),
      },
    } as Config);
    apiRef.current = api;
    onMountRef.current?.(api);
    return () => { api.destroy(); apiRef.current = null; };
  }, []); // mount once only

  return (
    <div
      className={className}
      style={{ width: '100%', height: '100%', position: 'relative', ...style }}
    >
      {/* Chessground mounts into this div — React must NOT manage its children */}
      <div ref={boardRef} style={{ width: '100%', height: '100%' }} />
      {/* NAG badges render in a sibling overlay — no DOM conflict */}
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 10 }}>
        <NagBadges nagMap={nagMap} orientation={orientation} />
      </div>
    </div>
  );
}
