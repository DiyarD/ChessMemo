// ─────────────────────────────────────────────
//  ChessMemo · Library Page
//  Left: study list with CRUD
//  Right: selected study → decks + lines
// ─────────────────────────────────────────────

import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Btn, IconBtn, InlineEdit, Badge, ConfirmDialog,
  EmptyState, Spinner, TextInput, Textarea, Modal, T,
} from '../components/ui';
import { DeckPanel } from '../components/study/DeckPanel';
import { exportStudyToFile } from '../utils/importExport';
import { useStore } from '../store';
import type { Study } from '../types';

// ─────────────────────────────────────────────
//  Create Study Modal
// ─────────────────────────────────────────────

function CreateStudyModal({
  open, onClose, onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (name: string, desc: string) => void;
}) {
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');

  const handleSubmit = () => {
    if (!name.trim()) return;
    onCreate(name.trim(), desc.trim());
    setName(''); setDesc('');
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="New Study" width={400}>
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <FieldLabel>Study name</FieldLabel>
          <TextInput
            value={name}
            onChange={setName}
            placeholder="e.g. Sicilian Najdorf repertoire"
            autoFocus
            onKeyDown={e => { if (e.key === 'Enter') handleSubmit(); }}
          />
        </div>
        <div>
          <FieldLabel>Description (optional)</FieldLabel>
          <Textarea value={desc} onChange={setDesc} placeholder="What is this study for?" rows={2} />
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
          <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
          <Btn variant="primary" onClick={handleSubmit} disabled={!name.trim()}>Create</Btn>
        </div>
      </div>
    </Modal>
  );
}

// ─────────────────────────────────────────────
//  Study row in the sidebar
// ─────────────────────────────────────────────

function StudyRow({
  study, active, onClick,
}: {
  study: Study;
  active: boolean;
  onClick: () => void;
}) {
  const { decks, lines, updateStudy, deleteStudy, dueCardCounts } = useStore();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [hover, setHover] = useState(false);

  const studyDecks = decks.filter(d => d.studyId === study.id);
  const studyLines = lines.filter(l => l.studyId === study.id);
  const due = studyLines.reduce((s, l) => s + (dueCardCounts[l.id] ?? 0), 0);

  return (
    <>
      <div
        onClick={onClick}
        onMouseEnter={() => setHover(true)}
        onMouseLeave={() => setHover(false)}
        style={{
          padding: '10px 12px',
          borderRadius: 8,
          background: active ? T.bg3 : hover ? T.bg2 : 'transparent',
          border: `1px solid ${active ? T.border2 : 'transparent'}`,
          cursor: 'pointer',
          transition: 'background 0.12s',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <InlineEdit
            value={study.name}
            onSave={(name) => updateStudy({ ...study, name })}
            style={{ fontSize: 14, fontWeight: 600, color: active ? T.text0 : T.text1, flex: 1 }}
          />
          {due > 0 && <Badge variant="accent">{due}</Badge>}
          <div
            style={{ opacity: hover ? 1 : 0, transition: 'opacity 0.12s' }}
            onClick={e => e.stopPropagation()}
          >
            <IconBtn icon="✕" onClick={() => setConfirmDelete(true)} danger title="Delete study" />
          </div>
        </div>
        <div style={{ fontSize: 12, color: T.text3, marginTop: 2 }}>
          {studyDecks.length} decks · {studyLines.length} lines
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete study"
        message={`Delete "${study.name}" and everything inside it? This cannot be undone.`}
        confirmLabel="Delete study"
        danger
        onConfirm={() => { deleteStudy(study.id); setConfirmDelete(false); }}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}

// ─────────────────────────────────────────────
//  Study detail panel (right side)
// ─────────────────────────────────────────────

function StudyDetail({ studyId }: { studyId: string }) {
  const navigate = useNavigate();
  const { studies, decks, lines, createDeck, updateStudy, dueCardCounts, moveCardCounts } = useStore();

  const study = studies.find(s => s.id === studyId);
  const studyDecks = decks.filter(d => d.studyId === studyId);
  const studyLines = lines.filter(l => l.studyId === studyId);
  const due = studyLines.reduce((s, l) => s + (dueCardCounts[l.id] ?? 0), 0);
  const total = studyLines.reduce((s, l) => s + (moveCardCounts[l.id] ?? 0), 0);

  if (!study) return null;

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '32px 32px 60px' }}>
      {/* Study header */}
      <div style={{ marginBottom: 28 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
          <div style={{ flex: 1 }}>
            <InlineEdit
              value={study.name}
              onSave={(name) => updateStudy({ ...study, name })}
              style={{ fontSize: 26, fontWeight: 700, color: T.text0, letterSpacing: '-0.02em' }}
              inputStyle={{ fontSize: 24 }}
            />
            {study.description && (
              <p style={{ color: T.text3, fontSize: 13, marginTop: 6, lineHeight: 1.5 }}>
                {study.description}
              </p>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8, flexShrink: 0, marginTop: 4 }}>
            {due > 0 && (
              <Btn variant="primary" onClick={() => navigate(`/review?studyId=${studyId}`)}>
                Review {due} due
              </Btn>
            )}
            <Btn variant="ghost" onClick={() => exportStudyToFile(studyId)}>
              ↓ Export
            </Btn>
            <Btn variant="ghost" onClick={() => createDeck(studyId, 'New Deck')}>
              + Deck
            </Btn>
          </div>
        </div>

        {/* Stats row */}
        <div style={{ display: 'flex', gap: 20, marginTop: 14 }}>
          {[
            { label: 'Decks',  value: studyDecks.length },
            { label: 'Lines',  value: studyLines.length },
            { label: 'Cards',  value: total },
            { label: 'Due',    value: due, accent: due > 0 },
          ].map(({ label, value, accent }) => (
            <div key={label} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 22, fontWeight: 700, color: accent ? T.accent : T.text0 }}>
                {value}
              </div>
              <div style={{ fontSize: 11, color: T.text3, textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                {label}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Decks */}
      {studyDecks.length === 0 ? (
        <EmptyState
          icon="📦"
          title="No decks yet"
          sub="Create a deck to start organizing your lines."
          action={<Btn variant="primary" onClick={() => createDeck(studyId, 'New Deck')}>+ Add deck</Btn>}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {studyDecks.map((deck, i) => (
            <DeckPanel key={deck.id} deck={deck} defaultOpen={i === 0} />
          ))}
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
//  Library Page root
// ─────────────────────────────────────────────

export function LibraryPage() {
  const [params] = useSearchParams();
  const { studies, loadStudies, createStudy } = useStore();
  const [activeStudyId, setActiveStudyId] = useState<string | null>(
    params.get('studyId')
  );
  const [showCreate, setShowCreate] = useState(false);
  const [importing, setImporting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    loadStudies().finally(() => setLoading(false));
  }, []);

  // Auto-select first study
  useEffect(() => {
    if (!activeStudyId && studies.length > 0) {
      setActiveStudyId(studies[0].id);
    }
  }, [studies]);

  const filteredStudies = studies.filter(s =>
    s.name.toLowerCase().includes(search.toLowerCase())
  );

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const { importStudyFromFile: importFn } = await import('../utils/importExport');
      await importFn(file);
      await loadStudies();
    } catch (err: any) {
      alert(`Import failed: ${err.message}`);
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  return (
    <div style={{
      display: 'flex',
      height: '100vh',
      background: T.bg1,
      fontFamily: T.fontUi,
      overflow: 'hidden',
    }}>
      {/* Left sidebar: study list */}
      <div style={{
        width: 240,
        borderRight: `1px solid ${T.border}`,
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
        background: T.bg0,
        overflow: 'hidden',
      }}>
        <div style={{ padding: '16px 12px 10px', borderBottom: `1px solid ${T.border}` }}>
          <div style={{ fontSize: 11, color: T.text3, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>
            Studies
          </div>
          <TextInput
            value={search}
            onChange={setSearch}
            placeholder="Search…"
            style={{ fontSize: 12 }}
          />
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 8px' }}>
          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 24 }}>
              <Spinner />
            </div>
          ) : filteredStudies.length === 0 ? (
            <EmptyState icon="♟" title="No studies" sub="Create your first study to begin." />
          ) : (
            filteredStudies.map(study => (
              <StudyRow
                key={study.id}
                study={study}
                active={activeStudyId === study.id}
                onClick={() => setActiveStudyId(study.id)}
              />
            ))
          )}
        </div>

        <div style={{ padding: '10px 12px', borderTop: `1px solid ${T.border}`, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <Btn variant="primary" onClick={() => setShowCreate(true)} style={{ width: '100%', justifyContent: 'center' }}>
            + New Study
          </Btn>
          <label style={{ display: 'block' }}>
            <Btn
              variant="ghost"
              style={{ width: '100%', justifyContent: 'center' }}
              disabled={importing}
            >
              {importing ? 'Importing…' : '↑ Import Study'}
            </Btn>
            <input
              type="file"
              accept=".json"
              onChange={handleImportFile}
              style={{ display: 'none' }}
            />
          </label>
        </div>
      </div>

      {/* Right: study detail */}
      {activeStudyId ? (
        <StudyDetail studyId={activeStudyId} />
      ) : (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <EmptyState
            icon="📚"
            title="Select a study"
            sub="Choose a study from the left, or create a new one."
            action={<Btn variant="primary" onClick={() => setShowCreate(true)}>+ New Study</Btn>}
          />
        </div>
      )}

      <CreateStudyModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        onCreate={(name, desc) => {
          createStudy(name, desc).then(s => setActiveStudyId(s.id));
        }}
      />
    </div>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      fontSize: 11, color: T.text3,
      textTransform: 'uppercase', letterSpacing: '0.07em',
      marginBottom: 5,
    }}>{children}</div>
  );
}
