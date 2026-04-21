// ─────────────────────────────────────────────
//  ChessMemo · PGN Import Modal
//  Paste or upload a PGN, preview parsed lines,
//  choose target deck, then import.
// ─────────────────────────────────────────────

import { useState, useCallback } from 'react';
import { Modal, Btn, Textarea, Badge, T } from '../ui';
import { importPGN, type ImportedLine } from '../../utils/importExport';
import { useStore } from '../../store';
import type { Color, DeckID, StudyID } from '../../types';

interface PGNImportModalProps {
  open: boolean;
  onClose: () => void;
  defaultDeckId?: DeckID;
  defaultStudyId?: StudyID;
}

export function PGNImportModal({
  open, onClose, defaultDeckId, defaultStudyId,
}: PGNImportModalProps) {
  const { decks, studies, importLines } = useStore();
  const [pgn, setPgn] = useState('');
  const [parsed, setParsed] = useState<ImportedLine[]>([]);
  const [selectedDeckId, setSelectedDeckId] = useState<DeckID>(defaultDeckId ?? '');
  const [selectedStudyId, setSelectedStudyId] = useState<StudyID>(defaultStudyId ?? '');
  const [playerColor, setPlayerColor] = useState<Color | 'modal'>('modal');
  const [importing, setImporting] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const filteredDecks = selectedStudyId
    ? decks.filter(d => d.studyId === selectedStudyId)
    : decks;

  const handleParse = useCallback(async () => {
    setError('');
    if (!pgn.trim()) { setError('Paste a PGN first.'); return; }
    if (!selectedDeckId) { setError('Select a target deck.'); return; }
    const deck = decks.find(d => d.id === selectedDeckId);
    if (!deck) { setError('Deck not found.'); return; }
    const usedColor: Color = playerColor === 'modal' 
      ? deck.settings.defaultPlayerColor 
      : playerColor;
    try {
      setParsing(true);
      const lines = await importPGN(pgn, selectedDeckId, deck.studyId, usedColor);
      if (!lines.length) { setError('No valid games found in PGN.'); return; }
      setParsed(lines);
    } catch (e: any) {
      setError(`Parse error: ${e.message}`);
    } finally {
      setParsing(false);
    }
  }, [pgn, selectedDeckId, decks, playerColor]);

  const handleImport = useCallback(async () => {
    if (!parsed.length) return;
    setImporting(true);
    await importLines(parsed);
    setImporting(false);
    setDone(true);
    setTimeout(() => {
      setPgn(''); setParsed([]); setDone(false); setError('');
      onClose();
    }, 1200);
  }, [parsed, importLines, onClose]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setPgn(ev.target?.result as string ?? '');
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleClose = () => {
    if (!importing) { setPgn(''); setParsed([]); setError(''); setDone(false); setPlayerColor('both'); onClose(); }
  };

  return (
    <Modal open={open} onClose={handleClose} title="Import PGN" width={560}>
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* Study / deck selectors */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10 }}>
          <div>
            <Label>Study</Label>
            <select
              value={selectedStudyId}
              onChange={e => { setSelectedStudyId(e.target.value); setSelectedDeckId(''); }}
              style={selectStyle}
            >
              <option value="">All studies</option>
              {studies.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <Label>Target deck *</Label>
            <select
              value={selectedDeckId}
              onChange={e => setSelectedDeckId(e.target.value)}
              style={selectStyle}
            >
              <option value="">Select deck…</option>
              {filteredDecks.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div>
            <Label>Side to play</Label>
            <select
              value={playerColor}
              onChange={e => setPlayerColor(e.target.value as Color)}
              style={selectStyle}
            >
              <option value="modal">Deck default</option>
              <option value="both">Both</option>
              <option value="white">White</option>
              <option value="black">Black</option>
            </select>
          </div>
        </div>

        {/* PGN input */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <Label>PGN</Label>
            <label style={{ fontSize: 12, color: T.accent, cursor: 'pointer' }}>
              Upload .pgn file
              <input type="file" accept=".pgn,.txt" onChange={handleFileUpload} style={{ display: 'none' }} />
            </label>
          </div>
          <Textarea
            value={pgn}
            onChange={setPgn}
            placeholder={'[Event "..."]\n[White "..."]\n\n1. e4 e5 2. Nf3 ...'}
            rows={7}
          />
        </div>

        {error && (
          <div style={{ color: T.danger, fontSize: 13, background: T.dangerDim, padding: '8px 12px', borderRadius: 6 }}>
            {error}
          </div>
        )}

        {/* Preview */}
        {parsed.length > 0 && (
          <div style={{ background: T.bg3, border: `1px solid ${T.border}`, borderRadius: 8, padding: 12 }}>
            <div style={{ fontSize: 12, color: T.text3, marginBottom: 10, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              {parsed.length} line{parsed.length !== 1 ? 's' : ''} ready to import
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 180, overflowY: 'auto' }}>
              {parsed.map(({line: l}, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                  <span style={{ color: T.text1, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {l.title}
                  </span>
                  <Badge variant="muted">{l.moves.length} moves</Badge>
                  {l.eco && <Badge variant="accent">{l.eco}</Badge>}
                </div>
              ))}
            </div>
          </div>
        )}

        {done && (
          <div style={{ color: T.success, fontSize: 14, textAlign: 'center' }}>
            ✓ Imported successfully
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', paddingTop: 4 }}>
          <Btn variant="ghost" onClick={handleClose} disabled={importing}>Cancel</Btn>
          {parsed.length === 0
            ? <Btn variant="primary" onClick={handleParse} disabled={parsing}>{parsing ? 'Parsing…' : 'Parse PGN →'}</Btn>
            : <Btn variant="primary" onClick={handleImport} disabled={importing}>
                {importing ? 'Importing…' : `Import ${parsed.length} game${parsed.length !== 1 ? 's' : ''}`}
              </Btn>
          }
        </div>
      </div>
    </Modal>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontSize: 11, color: T.text3, textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 5 }}>
      {children}
    </div>
  );
}

const selectStyle: React.CSSProperties = {
  width: '100%',
  background: T.bg3,
  border: `1px solid ${T.border2}`,
  borderRadius: 5,
  color: T.text1,
  fontSize: 13,
  padding: '7px 10px',
  outline: 'none',
  fontFamily: 'inherit',
};
