// ─────────────────────────────────────────────
//  ChessMemo · AutoGradeToast
//  Shows auto-picked rating.
//  Space = accept, Z = cancel → manual grade buttons
//  Clicking a rating = override and advance
//  (Keyboard handled by ReviewView to avoid duplication)
// ─────────────────────────────────────────────

import type { AutoGradeResult, FSRSRating } from '../../types';
import { T } from '../ui';

const LABEL: Record<FSRSRating, string> = { 1: 'Again', 2: 'Hard', 3: 'Good', 4: 'Easy' };
const COLOR: Record<FSRSRating, string> = {
  1: T.danger, 2: T.warn, 3: T.success, 4: T.accent,
};

interface AutoGradeToastProps {
  result: AutoGradeResult;
  autoProgress?: number;
  onUndo: () => void;
  onOverride: (rating: FSRSRating) => void;
  onAccept: () => void;
}

export function AutoGradeToast({
  result, onUndo, onOverride, onAccept,
}: AutoGradeToastProps) {
  const { rating } = result;
  void onAccept;

  const reasonLabel: Record<AutoGradeResult['reason'], string> = {
    instant: 'instant',
    fast:    'fast',
    slow:    'slow',
    wrong:   'wrong',
  };

  return (
    <div style={{
      background: T.bg2,
      border: `1px solid ${COLOR[rating]}44`,
      borderRadius: 12,
      padding: '12px 16px',
      display: 'flex',
      flexDirection: 'column',
      gap: 10,
      boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
      minWidth: 220,
      fontFamily: "'Inter', system-ui, sans-serif",
    }}>

      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{
          background: COLOR[rating] + '22',
          border: `1px solid ${COLOR[rating]}`,
          color: COLOR[rating],
          borderRadius: 6,
          padding: '2px 10px',
          fontWeight: 700,
          fontSize: 13,
          letterSpacing: '0.04em',
        }}>
          {LABEL[rating]}
        </span>
        <span style={{ color: T.text3, fontSize: 12, flex: 1 }}>
          auto · {reasonLabel[result.reason]}
        </span>
        <button
          onClick={onUndo}
          title="Cancel auto-grade (Z)"
          style={{
            background: 'transparent',
            border: `1px solid ${T.border2}`,
            borderRadius: 5,
            color: T.text3,
            fontSize: 11,
            padding: '2px 8px',
            cursor: 'pointer',
            fontFamily: 'inherit',
          }}
        >
          manual (Z)
        </button>
      </div>

      {/* Override buttons */}
      <div style={{ display: 'flex', gap: 5 }}>
        {([1, 2, 3, 4] as FSRSRating[]).map(r => (
          <button
            key={r}
            onClick={() => onOverride(r)}
            style={{
              flex: 1,
              padding: '4px 0',
              borderRadius: 5,
              border: `1px solid ${r === rating ? COLOR[r] : T.border}`,
              background: r === rating ? COLOR[r] + '22' : 'transparent',
              color: r === rating ? COLOR[r] : T.text3,
              fontSize: 11,
              fontWeight: r === rating ? 700 : 400,
              cursor: 'pointer',
              fontFamily: 'inherit',
            }}
          >
            {LABEL[r]}
          </button>
        ))}
      </div>

      <div style={{ fontSize: 10, color: T.text3, textAlign: 'center' }}>
        Space to accept · Z to grade manually · 1-4 to override
      </div>
    </div>
  );
}
