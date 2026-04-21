// ─────────────────────────────────────────────
//  ChessMemo · DeckSettingsModal
//  Per-deck configuration for:
//   - Auto-grade timing thresholds
//   - Default player color
//   - Show eval bar
//   - Allow transpositions
//   - Hint tiers
// ─────────────────────────────────────────────

import { useState } from 'react';
import { Modal, Btn, T } from '../ui';
import { useStore } from '../../store';
import type { Deck, DeckSettings, Color } from '../../types';

interface DeckSettingsModalProps {
  deck: Deck;
  open: boolean;
  onClose: () => void;
}

export function DeckSettingsModal({ deck, open, onClose }: DeckSettingsModalProps) {
  const { updateDeck } = useStore();
  const [settings, setSettings] = useState<DeckSettings>({ ...deck.settings });
  const [dirty, setDirty] = useState(false);

  const patch = (p: Partial<DeckSettings>) => {
    setSettings(prev => ({ ...prev, ...p }));
    setDirty(true);
  };

  const patchAutoGrade = (p: Partial<DeckSettings['autoGrade']>) => {
    patch({ autoGrade: { ...settings.autoGrade, ...p } });
  };

  const handleSave = async () => {
    await updateDeck({ ...deck, settings });
    setDirty(false);
    onClose();
  };

  const handleClose = () => {
    setSettings({ ...deck.settings }); // reset on cancel
    setDirty(false);
    onClose();
  };

  return (
    <Modal open={open} onClose={handleClose} title={`Settings — ${deck.name}`} width={480}>
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 24 }}>

        {/* ── Auto-grade timing ─────────────── */}
        <Section
          title="Auto-grade timing"
          hint="How long (in seconds) before a correct move is graded Hard or Good instead of Easy."
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {(
              [
                { key: 'easyMs', label: 'Easy threshold',  color: T.accent,  hint: '≤ this → Easy' },
                { key: 'goodMs', label: 'Good threshold',  color: T.success, hint: '≤ this → Good' },
                { key: 'hardMs', label: 'Hard threshold',  color: T.warn,    hint: '≤ this → Hard; above = Hard anyway' },
              ] as const
            ).map(({ key, label, color, hint }) => (
              <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, color: T.text1, fontWeight: 500 }}>{label}</div>
                  <div style={{ fontSize: 11, color: T.text3 }}>{hint}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <input
                    type="number"
                    min={0.5}
                    max={60}
                    step={0.5}
                    value={settings.autoGrade[key] / 1000}
                    onChange={e => patchAutoGrade({ [key]: Math.max(0.5, parseFloat(e.target.value) || 1) * 1000 })}
                    style={{
                      width: 64, padding: '6px 8px',
                      background: T.bg3, border: `1px solid ${T.border2}`,
                      borderRadius: 5, color, fontWeight: 700,
                      fontSize: 14, textAlign: 'right',
                      outline: 'none', fontFamily: 'inherit',
                    }}
                  />
                  <span style={{ color: T.text3, fontSize: 12 }}>s</span>
                </div>
              </div>
            ))}

            {/* Visual timeline */}
            <AutoGradeTimeline settings={settings} />
          </div>
        </Section>

        {/* ── Default player color ──────────── */}
        <Section title="Default player color" hint="Applied to new lines created in this deck.">
          <div style={{ display: 'flex', gap: 8 }}>
            {(['white', 'black', 'both'] as Color[]).map(c => (
              <button
                key={c}
                onClick={() => patch({ defaultPlayerColor: c })}
                style={{
                  flex: 1, padding: '8px 0', borderRadius: 6,
                  border: `1px solid ${settings.defaultPlayerColor === c ? T.accent : T.border2}`,
                  background: settings.defaultPlayerColor === c ? T.accentDim : 'transparent',
                  color: settings.defaultPlayerColor === c ? T.accent : T.text3,
                  fontSize: 13, cursor: 'pointer', fontFamily: 'inherit',
                  textTransform: 'capitalize', fontWeight: settings.defaultPlayerColor === c ? 700 : 400,
                }}
              >
                {c === 'white' ? '♔ White' : c === 'black' ? '♚ Black' : '⇅ Both'}
              </button>
            ))}
          </div>
        </Section>

        {/* ── Toggle options ────────────────── */}
        <Section title="Behaviour">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Toggle
              label="Show eval bar on reveal"
              hint="Displays Stockfish evaluation after answering (requires Stockfish to load)."
              value={settings.showEvalBar}
              onChange={v => patch({ showEvalBar: v })}
            />
            <Toggle
              label="Allow transpositions"
              hint="Accept alternative move orders that reach the same position as correct."
              value={settings.allowTranspositions}
              onChange={v => patch({ allowTranspositions: v })}
            />
            <Toggle
              label="Hint tiers"
              hint="First hint reveals which piece to move, second hint shows the full destination."
              value={settings.hintTiers}
              onChange={v => patch({ hintTiers: v })}
            />
          </div>
        </Section>

        {/* ── Actions ──────────────────────── */}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <Btn variant="ghost" onClick={handleClose}>Cancel</Btn>
          <Btn variant="primary" onClick={handleSave} disabled={!dirty}>
            {dirty ? 'Save settings' : 'Saved'}
          </Btn>
        </div>
      </div>
    </Modal>
  );
}

// ── AutoGradeTimeline ─────────────────────────
// Visual bar showing where Easy/Good/Hard/Wrong thresholds fall

function AutoGradeTimeline({ settings }: { settings: DeckSettings }) {
  const { easyMs, goodMs, hardMs } = settings.autoGrade;
  const total = Math.max(hardMs * 1.3, 20000);
  const pct = (ms: number) => Math.min(100, (ms / total) * 100);

  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ fontSize: 11, color: T.text3, marginBottom: 6, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
        Timeline preview
      </div>
      <div style={{ position: 'relative', height: 28, background: T.bg3, borderRadius: 6, overflow: 'hidden' }}>
        {/* Easy zone */}
        <div style={{
          position: 'absolute', left: 0, top: 0, bottom: 0,
          width: `${pct(easyMs)}%`,
          background: T.accent + '33',
          borderRight: `1px solid ${T.accent}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <span style={{ fontSize: 10, color: T.accent, fontWeight: 700 }}>Easy</span>
        </div>
        {/* Good zone */}
        <div style={{
          position: 'absolute', left: `${pct(easyMs)}%`, top: 0, bottom: 0,
          width: `${pct(goodMs) - pct(easyMs)}%`,
          background: T.success + '22',
          borderRight: `1px solid ${T.success}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <span style={{ fontSize: 10, color: T.success, fontWeight: 700 }}>Good</span>
        </div>
        {/* Hard zone */}
        <div style={{
          position: 'absolute', left: `${pct(goodMs)}%`, top: 0, bottom: 0,
          width: `${pct(hardMs) - pct(goodMs)}%`,
          background: T.warn + '22',
          borderRight: `1px solid ${T.warn}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <span style={{ fontSize: 10, color: T.warn, fontWeight: 700 }}>Hard</span>
        </div>
        {/* Beyond hard */}
        <div style={{
          position: 'absolute', right: 0, top: 0, bottom: 0,
          left: `${pct(hardMs)}%`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <span style={{ fontSize: 10, color: T.text3 }}>still Hard</span>
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 3, fontSize: 10, color: T.text3 }}>
        <span>0s</span>
        <span>{(easyMs/1000).toFixed(1)}s</span>
        <span>{(goodMs/1000).toFixed(1)}s</span>
        <span>{(hardMs/1000).toFixed(1)}s</span>
        <span>{(total/1000).toFixed(0)}s+</span>
      </div>
    </div>
  );
}

// ── Sub-components ─────────────────────────────

function Section({ title, hint, children }: {
  title: string; hint?: string; children: React.ReactNode;
}) {
  return (
    <div>
      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: T.text0 }}>{title}</div>
        {hint && <div style={{ fontSize: 12, color: T.text3, marginTop: 2, lineHeight: 1.4 }}>{hint}</div>}
      </div>
      {children}
    </div>
  );
}

function Toggle({ label, hint, value, onChange }: {
  label: string; hint?: string; value: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <label style={{
      display: 'flex', alignItems: 'flex-start', gap: 12,
      cursor: 'pointer', userSelect: 'none',
    }}>
      {/* Custom toggle switch */}
      <div
        onClick={() => onChange(!value)}
        style={{
          width: 36, height: 20, borderRadius: 10, flexShrink: 0, marginTop: 2,
          background: value ? T.accent : T.bg3,
          border: `1px solid ${value ? T.accent : T.border2}`,
          position: 'relative', transition: 'background 0.15s',
          cursor: 'pointer',
        }}
      >
        <div style={{
          position: 'absolute',
          top: 2, left: value ? 17 : 2,
          width: 14, height: 14, borderRadius: '50%',
          background: value ? '#fff' : T.text3,
          transition: 'left 0.15s',
        }} />
      </div>
      <div>
        <div style={{ fontSize: 13, color: T.text1, fontWeight: 500 }}>{label}</div>
        {hint && <div style={{ fontSize: 11, color: T.text3, marginTop: 2, lineHeight: 1.4 }}>{hint}</div>}
      </div>
    </label>
  );
}
