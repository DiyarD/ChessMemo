// ─────────────────────────────────────────────
//  ChessMemo · AnnotationEditor
//  Fully bidirectional: manual form entries
//  update the board, and board-drawn shapes
//  populate the list.
// ─────────────────────────────────────────────

import { useState, useCallback } from 'react';
import type { DrawShape } from '@lichess-org/chessground/draw';
import { T, Btn, Textarea } from '../ui';
import type { Annotation, Arrow, SquareHighlight, ArrowColor } from '../../types';
import { emptyAnnotation } from '../../types';

// ── Colour map ────────────────────────────────

export const ARROW_COLORS: { value: ArrowColor; label: string; hex: string }[] = [
  { value: 'green',  label: 'Green',  hex: '#15781b' },
  { value: 'red',    label: 'Red',    hex: '#882020' },
  { value: 'blue',   label: 'Blue',   hex: '#003088' },
  { value: 'yellow', label: 'Yellow', hex: '#e68f00' },
  { value: 'orange', label: 'Orange', hex: '#b84800' },
];

const NAG_OPTIONS: { value: string; label: string; bg: string }[] = [
  { value: '!',  label: '!',  bg: '#15781b' },
  { value: '?',  label: '?',  bg: '#882020' },
  { value: '!!', label: '!!', bg: '#0a7a0a' },
  { value: '??', label: '??', bg: '#c0392b' },
  { value: '!?', label: '!?', bg: '#b84800' },
  { value: '?!', label: '?!', bg: '#e68f00' },
];

const HEX_TO_COLOR: Record<string, ArrowColor> = {
  '#15781b': 'green', 'green':  'green',
  '#882020': 'red',   'red':    'red',
  '#003088': 'blue',  'blue':   'blue',
  '#e68f00': 'yellow','yellow': 'yellow',
  '#b84800': 'orange','orange': 'orange',
  // Chessground default brush names
  'paleBlue':   'blue',
  'paleGreen':  'green',
  'paleRed':    'red',
  'paleGrey':   'blue',
};

function cgBrushToColor(brush: string): ArrowColor {
  return HEX_TO_COLOR[brush] ?? 'green';
}

// ── Shape row components ──────────────────────

function ShapeRow({
  label, color, onDelete,
}: { label: string; color: ArrowColor; onDelete: () => void }) {
  const c = ARROW_COLORS.find(x => x.value === color);
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 8,
      padding: '5px 8px', background: T.bg3, borderRadius: 5, fontSize: 13,
    }}>
      <span style={{ width: 10, height: 10, borderRadius: '50%', background: c?.hex, flexShrink: 0 }} />
      <span style={{ color: T.text2, flex: 1 }}>{label}</span>
      <span style={{ color: T.text3, fontSize: 11 }}>{c?.label}</span>
      <button onClick={onDelete} style={{ background: 'none', border: 'none', color: T.text3, cursor: 'pointer', fontSize: 13 }}>✕</button>
    </div>
  );
}

// ── Manual adder ──────────────────────────────

function ShapeAdder({ onAddArrow, onAddHighlight }: {
  onAddArrow:     (from: string, to: string, color: ArrowColor) => void;
  onAddHighlight: (sq: string, color: ArrowColor) => void;
}) {
  const [mode,   setMode]   = useState<'arrow' | 'highlight'>('arrow');
  const [from,   setFrom]   = useState('');
  const [to,     setTo]     = useState('');
  const [square, setSquare] = useState('');
  const [color,  setColor]  = useState<ArrowColor>('green');
  const sq = /^[a-h][1-8]$/i;

  const add = () => {
    if (mode === 'arrow') {
      if (!sq.test(from) || !sq.test(to)) return;
      onAddArrow(from.toLowerCase(), to.toLowerCase(), color);
      setFrom(''); setTo('');
    } else {
      if (!sq.test(square)) return;
      onAddHighlight(square.toLowerCase(), color);
      setSquare('');
    }
  };

  const inp: React.CSSProperties = {
    width: 44, padding: '5px 6px', background: T.bg3,
    border: `1px solid ${T.border2}`, borderRadius: 4,
    color: T.text0, fontSize: 12, textAlign: 'center',
    outline: 'none', fontFamily: 'inherit',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', gap: 6 }}>
        {(['arrow', 'highlight'] as const).map(m => (
          <button key={m} onClick={() => setMode(m)} style={{
            flex: 1, padding: '4px 0', borderRadius: 5, fontSize: 11,
            border: `1px solid ${mode === m ? T.accent : T.border2}`,
            background: mode === m ? T.accentDim : 'transparent',
            color: mode === m ? T.accent : T.text3,
            cursor: 'pointer', textTransform: 'capitalize', fontFamily: 'inherit',
          }}>{m}</button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
        {mode === 'arrow'
          ? <>
              <input value={from} onChange={e => setFrom(e.target.value)} placeholder="e4" style={inp} maxLength={2} />
              <span style={{ color: T.text3 }}>→</span>
              <input value={to}   onChange={e => setTo(e.target.value)}   placeholder="e5" style={inp} maxLength={2} />
            </>
          : <input value={square} onChange={e => setSquare(e.target.value)} placeholder="e4" style={inp} maxLength={2} />
        }
        <div style={{ display: 'flex', gap: 4, marginLeft: 'auto' }}>
          {ARROW_COLORS.map(c => (
            <button key={c.value} onClick={() => setColor(c.value)} title={c.label}
              style={{ width: 16, height: 16, borderRadius: '50%', background: c.hex, border: color === c.value ? `2px solid ${T.text0}` : '2px solid transparent', cursor: 'pointer', padding: 0 }}
            />
          ))}
        </div>
        <Btn size="sm" variant="primary" onClick={add}>Add</Btn>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
//  Main component
// ─────────────────────────────────────────────

interface AnnotationEditorProps {
  annotation: Annotation;
  onChange:   (ann: Annotation) => void;
  /**
   * Pass this to ChessBoard's onShapesChange prop so
   * board-drawn shapes flow back into the annotation list.
   */
  onBoardShapes?: (shapes: DrawShape[]) => void;
  label?:   string;
  compact?: boolean;
}

export function AnnotationEditor({
  annotation, onChange, label, compact = false,
}: AnnotationEditorProps) {
  const up = useCallback((p: Partial<Annotation>) => onChange({ ...annotation, ...p }), [annotation, onChange]);

  const addArrow = (from: string, to: string, color: ArrowColor) => {
    if (annotation.arrows.some(a => a.from === from && a.to === to && a.color === color)) return;
    up({ arrows: [...annotation.arrows, { from, to, color }] });
  };
  const removeArrow = (i: number) => up({ arrows: annotation.arrows.filter((_, j) => j !== i) });

  const addHighlight = (square: string, color: ArrowColor) => {
    if (annotation.highlights.some(h => h.square === square && h.color === color)) return;
    up({ highlights: [...annotation.highlights, { square, color }] });
  };
  const removeHighlight = (i: number) => up({ highlights: annotation.highlights.filter((_, j) => j !== i) });

  const hasContent = annotation.arrows.length > 0 || annotation.highlights.length > 0 || annotation.note.trim().length > 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

      {label && (
        <div style={{
          fontSize: 11, color: T.text3, textTransform: 'uppercase', letterSpacing: '0.08em',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        }}>
          <span>{label}</span>
          {hasContent && (
            <button onClick={() => onChange(emptyAnnotation())}
              style={{ background: 'none', border: 'none', color: T.danger, fontSize: 11, cursor: 'pointer' }}>
              Clear all
            </button>
          )}
        </div>
      )}

      {/* Note */}
      <div>
        <SL>Note</SL>
        <Textarea value={annotation.note} onChange={note => up({ note })}
          placeholder="Add a note explaining this position, idea, or theme…"
          rows={compact ? 2 : 3} />
      </div>

      {/* Reveal timing */}
      <div>
        <SL>Show annotation</SL>
        <div style={{ display: 'flex', gap: 6 }}>
          {(['before', 'after'] as const).map(v => (
            <button key={v} onClick={() => up({ reveal: v })} style={{
              flex: 1, padding: '6px 0', borderRadius: 5, fontSize: 12,
              border: `1px solid ${annotation.reveal === v ? T.accent : T.border2}`,
              background: annotation.reveal === v ? T.accentDim : 'transparent',
              color: annotation.reveal === v ? T.accent : T.text3,
              cursor: 'pointer', fontFamily: 'inherit',
            }}>
              {v === 'before' ? '⟵ Before move' : 'After move ⟶'}
            </button>
          ))}
        </div>
        <div style={{ fontSize: 11, color: T.text3, marginTop: 4, lineHeight: 1.4 }}>
          {annotation.reveal === 'before'
            ? 'Shown before the user plays — use for setup hints.'
            : 'Revealed after the correct move — use to explain why.'}
        </div>
      </div>

      {/* Engine eval toggle */}
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', userSelect: 'none' }}>
        <input type="checkbox" checked={annotation.showEngineEval}
          onChange={e => up({ showEngineEval: e.target.checked })}
          style={{ accentColor: T.accent }} />
        <span style={{ fontSize: 13, color: T.text2 }}>Show engine eval bar on reveal</span>
      </label>

      {/* NAG selector */}
      <div>
        <SL>Move assessment</SL>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
          {NAG_OPTIONS.map(opt => (
            <button key={opt.value} onClick={() => up({ nag: annotation.nag === opt.value ? undefined : opt.value })} style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              width: 32, height: 32, borderRadius: '50%',
              background: annotation.nag === opt.value ? opt.bg : T.bg3,
              color: annotation.nag === opt.value ? '#fff' : T.text2,
              border: annotation.nag === opt.value ? `2px solid ${opt.bg}` : `1px solid ${T.border2}`,
              fontSize: 14, fontWeight: 800, fontFamily: 'serif',
              cursor: 'pointer', lineHeight: 1, padding: 0,
            }}>{opt.label}</button>
          ))}
          {annotation.nag && (
            <button onClick={() => up({ nag: undefined })} style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              width: 32, height: 32, borderRadius: '50%',
              background: T.bg3, color: T.danger,
              border: `1px solid ${T.border2}`,
              fontSize: 14, cursor: 'pointer', lineHeight: 1, padding: 0,
            }}>✕</button>
          )}
        </div>
      </div>

      {!compact && (
        <>
          {/* Arrows list */}
          <div>
            <SL>Arrows ({annotation.arrows.length})</SL>
            {annotation.arrows.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginBottom: 8 }}>
                {annotation.arrows.map((a, i) => (
                  <ShapeRow key={i} label={`${a.from} → ${a.to}`} color={a.color} onDelete={() => removeArrow(i)} />
                ))}
              </div>
            )}
          </div>

          {/* Highlights list */}
          <div>
            <SL>Square highlights ({annotation.highlights.length})</SL>
            {annotation.highlights.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginBottom: 8 }}>
                {annotation.highlights.map((h, i) => (
                  <ShapeRow key={i} label={h.square} color={h.color} onDelete={() => removeHighlight(i)} />
                ))}
              </div>
            )}
          </div>

          {/* Manual adder */}
          <div>
            <SL>Add shape</SL>
            <ShapeAdder onAddArrow={addArrow} onAddHighlight={addHighlight} />
            <div style={{ fontSize: 11, color: T.text3, marginTop: 6 }}>
              Right-click drag on the board to draw arrows. Shapes drawn on the board are captured automatically.
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ── Re-export the board shapes handler for StudyEditor ─────────

/**
 * Converts Chessground DrawShape[] back to our Arrow/SquareHighlight types
 * and merges them into the annotation. Call this from the onShapesChange callback.
 */
export function mergeDrawShapes(existing: Annotation, shapes: DrawShape[]): Annotation {
  const arrows: Arrow[] = [];
  const highlights: SquareHighlight[] = [];

  for (const s of shapes) {
    if (!s.orig) continue;
    const color = cgBrushToColor(s.brush ?? 'green');
    if (s.dest) {
      arrows.push({ from: s.orig as string, to: s.dest as string, color });
    } else {
      highlights.push({ square: s.orig as string, color });
    }
  }

  return { ...existing, arrows, highlights };
}

function SL({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 11, color: T.text3, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 6 }}>
      {children}
    </div>
  );
}
