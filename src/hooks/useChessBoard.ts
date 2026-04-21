// ─────────────────────────────────────────────
//  ChessMemo · useChessBoard
//  Manages chess logic (chess.js) and imperatively
//  drives a mounted Chessground instance.
//
//  Key design rules from the actual API:
//   - api.setAutoShapes(shapes)  → replaces ALL auto-drawn shapes
//   - api.setShapes(shapes)      → replaces user-drawn shapes
//   - Config.drawable.onChange   → fires after user draw/erase
//   - movable.color controls WHICH side can drag pieces
//   - turnColor tells Chessground whose turn it is (for dests)
// ─────────────────────────────────────────────

import { useRef, useCallback, useEffect, useState } from 'react';
import { Chess } from 'chess.js';
import type { Api } from '@lichess-org/chessground/api';
import type { Config } from '@lichess-org/chessground/config';
import type { DrawShape } from '@lichess-org/chessground/draw';
import type { Color, Key } from '@lichess-org/chessground/types';
import type { Arrow, SquareHighlight, FEN, SAN } from '../types';

export type BoardMode = 'review' | 'editor' | 'viewer' | 'setup';

export interface UseBoardOptions {
  initialFen?: FEN;
  orientation?: 'white' | 'black';
  playerColor?: 'white' | 'black' | 'both';
  mode: BoardMode;
  onMove?: (san: SAN, fen: FEN) => void;
}

export function useChessBoard(opts: UseBoardOptions) {
  const {
    initialFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    orientation = 'white',
    playerColor = 'white',
    mode,
    onMove,
  } = opts;

  const apiRef       = useRef<Api | null>(null);
  const chessRef     = useRef(new Chess(initialFen));
  const modeRef      = useRef(mode);
  const playerRef    = useRef(playerColor);
  const onMoveRef    = useRef(onMove);
  const [fen, setFen] = useState<FEN>(initialFen);

  // Keep refs current to avoid stale closures
  useEffect(() => { modeRef.current    = mode;        }, [mode]);
  useEffect(() => { playerRef.current  = playerColor; }, [playerColor]);
  useEffect(() => { onMoveRef.current  = onMove;      }, [onMove]);

  // ── Compute legal destinations ─────────────────

  const getDests = useCallback((): Map<Key, Key[]> => {
    const m = new Map<Key, Key[]>();
    if (modeRef.current === 'viewer' || modeRef.current === 'setup') return m;
    chessRef.current.moves({ verbose: true }).forEach(mv => {
      const k = mv.from as Key;
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(mv.to as Key);
    });
    return m;
  }, []);

  // Which color can drag: viewer = none, editor/setup = both, review = player's color on their turn
  const getMovableColor = useCallback((): Color | 'both' | undefined => {
    if (modeRef.current === 'viewer') return undefined;
    if (modeRef.current === 'editor' || modeRef.current === 'setup') return 'both';
    const pc = playerRef.current;
    if (pc === 'both') return 'both';
    return pc as Color;
  }, []);

  // ── Sync chess state → Chessground ─────────────

  const sync = useCallback(() => {
    const api = apiRef.current;
    if (!api) return;
    const g     = chessRef.current;
    const turn  = g.turn() === 'w' ? 'white' : 'black';

    const pc    = getMovableColor();
    const dests = (pc === undefined)
      ? new Map<Key, Key[]>()
      : (modeRef.current === 'review' && pc !== 'both' && pc !== turn)
        ? new Map<Key, Key[]>()
        : getDests();

    const isSetup = modeRef.current === 'setup';

    api.set({
      fen:       g.fen(),
      turnColor: turn,
      movable: {
        color:     dests.size > 0 ? pc : undefined,
        dests,
        free:      modeRef.current === 'editor' || isSetup,
        events: {
          after: (orig: Key, dest: Key) => {
            if (isSetup) {
              try {
                chessRef.current.move({ from: orig, to: dest, promotion: 'q' });
                setFen(chessRef.current.fen());
              } catch {
                chessRef.current.undo();
                setFen(chessRef.current.fen());
              }
            } else {
              try {
                const result = chessRef.current.move({ from: orig, to: dest, promotion: 'q' });
                if (!result) return;
                const newFen = chessRef.current.fen();
                setFen(newFen);
                onMoveRef.current?.(result.san, newFen);
                setTimeout(() => sync(), 0);
              } catch { /* illegal — chessground snaps back */ }
            }
          },
        },
      },
    } as Config);
  }, [getDests, getMovableColor]);

  // ── Mount ───────────────────────────────────────

  const mountChessground = useCallback((api: Api) => {
    apiRef.current = api;
    api.set({
      orientation: orientation as Color,
      animation:   { enabled: true, duration: 180 },
      highlight:   { lastMove: true, check: true },
      drawable:    { enabled: true, visible: true, defaultSnapToValidMove: true },
    } as Config);
    sync();
  }, [orientation, sync]);

  // Re-sync when mode / playerColor prop changes (e.g. review phase switches)
  useEffect(() => { sync(); }, [mode, playerColor, sync]);

  // ── Public imperative API ───────────────────────

  const playMove = useCallback((san: SAN): boolean => {
    try {
      const r = chessRef.current.move(san);
      if (!r) return false;
      setFen(chessRef.current.fen());
      setTimeout(() => sync(), 0);
      return true;
    } catch { return false; }
  }, [sync]);

  const undoMove = useCallback(() => {
    chessRef.current.undo();
    setFen(chessRef.current.fen());
    setTimeout(() => sync(), 0);
  }, [sync]);

  const resetToFen = useCallback((newFen: FEN) => {
    chessRef.current = new Chess(newFen);
    setFen(newFen);
    setTimeout(() => {
      const api = apiRef.current;
      if (api) {
        api.state.dom.bounds.clear();
      }
      sync();
    }, 0);
  }, [sync]);

  const getFen = useCallback((): FEN => {
    return chessRef.current.fen();
  }, []);

  const setAutoShapes = useCallback((shapes: DrawShape[]) => {
    apiRef.current?.setAutoShapes(shapes);
  }, []);

  const setArrows = useCallback((arrows: Arrow[]) => {
    const shapes: DrawShape[] = arrows.map(a => ({
      orig:  a.from as Key,
      dest:  a.to   as Key,
      brush: a.color,
    }));
    apiRef.current?.setAutoShapes(shapes);
  }, []);

  const setHighlights = useCallback((highlights: SquareHighlight[]) => {
    const shapes: DrawShape[] = highlights.map(h => ({
      orig:  h.square as Key,
      brush: h.color,
    }));
    apiRef.current?.setAutoShapes(shapes);
  }, []);

  const setAnnotationShapes = useCallback((arrows: Arrow[], highlights: SquareHighlight[]) => {
    const shapes: DrawShape[] = [
      ...arrows.map(a => ({ orig: a.from as Key, dest: a.to as Key, brush: a.color })),
      ...highlights.map(h => ({ orig: h.square as Key, brush: h.color })),
    ];
    apiRef.current?.setAutoShapes(shapes);
  }, []);

  const clearAnnotations = useCallback(() => {
    apiRef.current?.setAutoShapes([]);
  }, []);

  const setOrientation = useCallback((color: 'white' | 'black') => {
    apiRef.current?.set({ orientation: color as Color } as Config);
  }, []);

  const setInteractable = useCallback((on: boolean) => {
    if (!on) {
      apiRef.current?.set({ movable: { color: undefined, dests: new Map() } } as Config);
    } else {
      sync();
    }
  }, [sync]);

  return {
    chess: chessRef,
    fen,
    mountChessground,
    playMove,
    undoMove,
    resetToFen,
    getFen,
    setPosition: resetToFen,
    setArrows,
    setHighlights,
    setAnnotationShapes,
    setAutoShapes,
    clearAnnotations,
    setOrientation,
    setInteractable,
  };
}
