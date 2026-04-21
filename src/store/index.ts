// ─────────────────────────────────────────────
//  ChessMemo · Global Store (Zustand)
//  Slices: studies | review | editor | ui
// ─────────────────────────────────────────────

import { create } from 'zustand';
import { Chess } from 'chess.js';
import { nanoid } from 'nanoid';
import type {
  Study, Deck, Line, MoveCard, QuestionCard, AnyCard,
  FSRSRating, AutoGradeResult, ReviewResult,
  StudyID, DeckID, LineID, VariationTreeNode,
} from '../types';
import { newFSRSState, defaultDeckSettings, emptyAnnotation } from '../types';
import type { FSRSCardState } from '../types';
import { studyDB, deckDB, lineDB, moveCardDB, questionCardDB, reviewLogDB } from '../db';
import { scheduleCard, autoGrade } from '../fsrs';
import { isMoveCard } from '../types';
import type { ImportedLine } from '../utils/importExport';

// ─────────────────────────────────────────────
//  Slice types
// ─────────────────────────────────────────────

interface StudiesSlice {
  studies: Study[];
  decks: Deck[];
  lines: Line[];
  moveCardCounts: Record<string, number>; // lineId → total cards
  dueCardCounts: Record<string, number>;  // lineId → due cards
  loadStudies: () => Promise<void>;
  createStudy: (name: string, description?: string) => Promise<Study>;
  updateStudy: (study: Study) => Promise<void>;
  deleteStudy: (id: StudyID) => Promise<void>;
  createDeck: (studyId: StudyID, name: string) => Promise<Deck>;
  updateDeck: (deck: Deck) => Promise<void>;
  deleteDeck: (id: DeckID) => Promise<void>;
  createLine: (deckId: DeckID, studyId: StudyID, partial?: Partial<Line>) => Promise<Line>;
  updateLine: (line: Line) => Promise<void>;
  deleteLine: (id: LineID, deleteChildren?: boolean) => Promise<void>;
  duplicateLine: (lineId: LineID) => Promise<Line | null>;
  getVariationTree: (lineId: LineID) => Promise<VariationTreeNode | null>;
  getChildren: (lineId: LineID) => Promise<Line[]>;
  getParent: (lineId: LineID) => Promise<Line | undefined>;
  repairParentMoveIndex: (lineId: LineID, deletedIndex: number) => Promise<void>;
  importLines: (lines: Line[] | ImportedLine[]) => Promise<void>;
  refreshCardCounts: () => Promise<void>;
}

interface ReviewSlice {
  queue: AnyCard[];
  currentIndex: number;
  sessionResults: ReviewResult[];
  moveStartTime: number | null;
  pendingAutoGrade: AutoGradeResult | null;
  loadDueCards: (deckId?: DeckID) => Promise<void>;
  startMoveTimer: () => void;
  submitMove: (correct: boolean) => AutoGradeResult | null;
  applyRating: (rating: FSRSRating, isOverride?: boolean) => Promise<void>;
  dismissAutoGrade: () => void;
  resetSession: () => void;
}

interface EditorSlice {
  editingLine: Line | null;
  isDirty: boolean;
  setEditingLine: (line: Line | null) => void;
  updateEditingLine: (patch: Partial<Line>) => void;
  saveEditingLine: () => Promise<void>;
}

interface UISlice {
  sidebarOpen: boolean;
  activeStudyId: StudyID | null;
  activeDeckId: DeckID | null;
  toggleSidebar: () => void;
  setActiveStudy: (id: StudyID | null) => void;
  setActiveDeck: (id: DeckID | null) => void;
}

type Store = StudiesSlice & ReviewSlice & EditorSlice & UISlice;

// ─────────────────────────────────────────────
//  Store
// ─────────────────────────────────────────────

export const useStore = create<Store>((set, get) => ({

  // ── Studies ──────────────────────────────────

  studies: [],
  decks: [],
  lines: [],
  moveCardCounts: {},
  dueCardCounts: {},

  loadStudies: async () => {
    const [studies, decks, lines] = await Promise.all([
      studyDB.getAll(),
      deckDB.getAll(),
      lineDB.getAll(),
    ]);
    set({ studies, decks, lines });
    await get().refreshCardCounts();
  },

  refreshCardCounts: async () => {
    const lines = get().lines;
    const now = Date.now();
    const counts = await Promise.all(
      lines.map(async (l) => {
        const cards = await moveCardDB.getByLine(l.id);
        const due = cards.filter(c => c.fsrsState.due <= now).length;
        return { id: l.id, total: cards.length, due };
      })
    );
    const moveCardCounts: Record<string, number> = {};
    const dueCardCounts: Record<string, number> = {};
    counts.forEach(({ id, total, due }) => {
      moveCardCounts[id] = total;
      dueCardCounts[id] = due;
    });
    set({ moveCardCounts, dueCardCounts });
  },

  createStudy: async (name, description = '') => {
    const study: Study = {
      id: nanoid(), name, description,
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    await studyDB.put(study);
    set(s => ({ studies: [...s.studies, study] }));
    return study;
  },

  updateStudy: async (study) => {
    const updated = { ...study, updatedAt: Date.now() };
    await studyDB.put(updated);
    set(s => ({ studies: s.studies.map(x => x.id === study.id ? updated : x) }));
  },

  deleteStudy: async (id) => {
    // Batch cascade: delete all cards → lines → decks → study
    await moveCardDB.deleteByStudy(id);
    await questionCardDB.deleteByStudy(id);
    await lineDB.deleteByStudy(id);
    await deckDB.deleteByStudy(id);
    await studyDB.delete(id);
    set(s => ({
      studies: s.studies.filter(x => x.id !== id),
      decks: s.decks.filter(x => x.studyId !== id),
      lines: s.lines.filter(x => x.studyId !== id),
    }));
    await get().refreshCardCounts();
  },

  createDeck: async (studyId, name) => {
    const deck: Deck = {
      id: nanoid(), studyId, name, description: '',
      settings: defaultDeckSettings(),
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    await deckDB.put(deck);
    set(s => ({ decks: [...s.decks, deck] }));
    return deck;
  },

  updateDeck: async (deck) => {
    const updated = { ...deck, updatedAt: Date.now() };
    await deckDB.put(updated);
    set(s => ({ decks: s.decks.map(x => x.id === deck.id ? updated : x) }));
  },

  deleteDeck: async (id) => {
    // Batch cascade: delete cards → lines → deck
    await moveCardDB.deleteByDeck(id);
    await questionCardDB.deleteByDeck(id);
    await lineDB.deleteByDeck(id);
    await deckDB.delete(id);
    set(s => ({
      decks: s.decks.filter(x => x.id !== id),
      lines: s.lines.filter(l => l.deckId !== id),
    }));
    await get().refreshCardCounts();
  },

  createLine: async (deckId, studyId, partial = {}) => {
    const deck = get().decks.find(d => d.id === deckId);
    if (!deck) throw new Error(`Cannot create line: deck "${deckId}" not found.`);
    const line: Line = {
      id: nanoid(), deckId, studyId,
      title: 'New Line',
      prompt: '',
      startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
      moves: [],
      playerColor: deck.settings.defaultPlayerColor,
      excludedMoves: [],
      tags: [],
      annotation: emptyAnnotation(),
      createdAt: Date.now(), updatedAt: Date.now(),
      ...partial,
    };
    await lineDB.put(line);
    await spawnMoveCards(line);
    set(s => ({ lines: [...s.lines, line] }));
    await get().refreshCardCounts();
    return line;
  },

  updateLine: async (line) => {
    const deck = get().decks.find(d => d.id === line.deckId);
    if (!deck) throw new Error(`Cannot update line: deck "${line.deckId}" not found.`);
    const updated = { ...line, updatedAt: Date.now() };
    await lineDB.put(updated);

    const existingCards = await moveCardDB.getByLine(line.id);
    const existingAnnotations = new Map(existingCards.map(c => [c.moveIndex, c.annotation]));
    const existingFsrs = new Map(existingCards.map(c => [c.moveIndex, c.fsrsState]));

    await moveCardDB.deleteByLine(line.id);
    await spawnMoveCards(updated, existingAnnotations, undefined, existingFsrs);

    set(s => ({ lines: s.lines.map(l => l.id === line.id ? updated : l) }));
    await get().refreshCardCounts();
  },

  deleteLine: async (id, deleteChildren = false) => {
    const children = await lineDB.getByParent(id);
    if (children.length > 0 && !deleteChildren) {
      throw new Error(`LINE_HAS_CHILDREN:${children.length}`);
    }
    for (const child of children) {
      await get().deleteLine(child.id, true);
    }
    await lineDB.delete(id);
    await moveCardDB.deleteByLine(id);
    set(s => ({ lines: s.lines.filter(l => l.id !== id) }));
    await get().refreshCardCounts();
  },

  duplicateLine: async (lineId) => {
    const line = get().lines.find(l => l.id === lineId);
    if (!line) return null;
    const deck = get().decks.find(d => d.id === line.deckId);
    if (!deck) throw new Error(`Cannot duplicate line: deck "${line.deckId}" not found.`);
    const newLine = await get().createLine(line.deckId, line.studyId, {
      ...line,
      id: undefined as any,
      title: `${line.title} (copy)`,
      createdAt: undefined as any,
      updatedAt: undefined as any,
    });
    const children = await lineDB.getByParent(lineId);
    for (const child of children) {
      const duplicatedChild = await get().duplicateLine(child.id);
      if (duplicatedChild) {
        const updatedChild = { ...duplicatedChild, parentId: newLine.id };
        await lineDB.put(updatedChild);
        set(s => ({ lines: s.lines.map(l => l.id === updatedChild.id ? updatedChild : l) }));
      }
    }
    return newLine;
  },

  getVariationTree: async (lineId): Promise<VariationTreeNode | null> => {
    const line = get().lines.find(l => l.id === lineId);
    if (!line) return null;
    const children = await lineDB.getByParent(lineId);
    const childNodes: VariationTreeNode[] = [];
    for (const child of children) {
      const node = await get().getVariationTree(child.id);
      if (node) childNodes.push(node);
    }
    return { line, children: childNodes };
  },

  getChildren: async (lineId): Promise<Line[]> => {
    return lineDB.getByParent(lineId);
  },

  getParent: async (lineId): Promise<Line | undefined> => {
    const line = get().lines.find(l => l.id === lineId);
    if (!line?.parentId) return undefined;
    return get().lines.find(l => l.id === line.parentId);
  },

  repairParentMoveIndex: async (lineId, deletedIndex) => {
    const children = await lineDB.getByParent(lineId);
    for (const child of children) {
      if (child.parentMoveIndex !== undefined && child.parentMoveIndex > deletedIndex) {
        const updated = { ...child, parentMoveIndex: child.parentMoveIndex - 1 };
        await lineDB.put(updated);
        set(s => ({ lines: s.lines.map(l => l.id === updated.id ? updated : l) }));
      }
    }
  },

  importLines: async (importedLines) => {
    const normalised: Array<{ line: Line; perMoveAnnotations?: Map<number, any>; perMoveNags?: Map<number, string> }> =
      importedLines.map((il: any) => 'line' in il ? il : { line: il });

    const deckIds = new Set(normalised.map(n => n.line.deckId));
    for (const deckId of deckIds) {
      if (!get().decks.find(d => d.id === deckId)) {
        throw new Error(`Cannot import lines: deck "${deckId}" not found.`);
      }
    }

    for (const { line, perMoveAnnotations, perMoveNags } of normalised) {
      await lineDB.put(line);
      await moveCardDB.deleteByLine(line.id);
      await spawnMoveCards(line, perMoveAnnotations, perMoveNags);
    }

    const lines = normalised.map(n => n.line);
    set(s => {
      const existingIds = new Set(s.lines.map(l => l.id));
      const newLines = lines.filter(l => !existingIds.has(l.id));
      const updated  = s.lines.map(l => lines.find(x => x.id === l.id) ?? l);
      return { lines: [...updated, ...newLines] };
    });
    await get().refreshCardCounts();
  },

  // ── Review ───────────────────────────────────

  queue: [],
  currentIndex: 0,
  sessionResults: [],
  moveStartTime: null,
  pendingAutoGrade: null,

  loadDueCards: async (deckId) => {
    const [moveCards, questionCards] = await Promise.all([
      moveCardDB.getDue(),
      questionCardDB.getDue(),
    ]);
    // Migrate: move legacy card-level `nag` into `annotation.nag`
    const migrated = moveCards.map(card => {
      const cardAny = card as any;
      if (cardAny.nag && !card.annotation?.nag) {
        return { ...card, annotation: { ...card.annotation, nag: cardAny.nag } };
      }
      return card;
    });
    const changed = migrated.filter((c, i) => c !== moveCards[i]);
    if (changed.length) {
      await moveCardDB.putMany(changed);
    }
    let all: AnyCard[] = [...migrated, ...questionCards];

    if (deckId) {
      const deckLines = new Set(
        get().lines.filter(l => l.deckId === deckId).map(l => l.id)
      );
      all = all.filter(c =>
        isMoveCard(c) ? deckLines.has((c as any).lineId) : (c as any).deckId === deckId
      );
    }

    // Filter: respect each line's playerColor setting
    let lines = get().lines;
    if (lines.length === 0) {
      lines = await lineDB.getAll();
    }
    const lineMap = new Map(lines.map(l => [l.id, l]));
    all = all.filter(c => {
      if (!isMoveCard(c)) return true;
      const card = c as unknown as MoveCard;
      const line = lineMap.get(card.lineId);
      if (!line) return false; // Exclude if line not found
      if (line.playerColor === 'both') return true;
      
      const tempChess = new Chess(line.startFen);
      for (let i = 0; i < card.moveIndex; i++) {
        try { tempChess.move(line.moves[i]); } catch { break; }
      }
      const isWhiteTurn = tempChess.turn() === 'w';
      return line.playerColor === 'white' ? isWhiteTurn : !isWhiteTurn;
    });

    all.sort((a, b) => {
  const aIsNew = a.fsrsState.state === 'new';
  const bIsNew = b.fsrsState.state === 'new';
  if (aIsNew && !bIsNew) return 1;  // new cards last
  if (!aIsNew && bIsNew) return -1; // new cards last
  if (aIsNew && bIsNew) {
    // Both new: sort by moveIndex (sequential)
    if (isMoveCard(a) && isMoveCard(b)) {
      return (a as unknown as MoveCard).moveIndex - (b as unknown as MoveCard).moveIndex;
    }
    return 0;
  }
  // Both due: oldest first
  return a.fsrsState.due - b.fsrsState.due;
});
    set({ queue: all, currentIndex: 0, sessionResults: [], pendingAutoGrade: null });
  },

  startMoveTimer: () => set({ moveStartTime: Date.now() }),

  submitMove: (correct) => {
    const { moveStartTime, queue, currentIndex, lines, decks } = get();
    const card = queue[currentIndex];
    if (!card || !isMoveCard(card)) return null;

    const line = lines.find(l => l.id === (card as any).lineId);
    const deck = decks.find(d => d.id === line?.deckId);
    if (!deck) return null;

    const responseTimeMs = moveStartTime ? Date.now() - moveStartTime : 5000;
    const rating = autoGrade(responseTimeMs, correct, deck.settings.autoGrade) as FSRSRating;

    const result: AutoGradeResult = {
      rating,
      responseTimeMs,
      reason: !correct ? 'wrong' : rating === 4 ? 'instant' : rating === 3 ? 'fast' : 'slow',
    };
    set({ pendingAutoGrade: result });
    return result;
  },

  applyRating: async (rating, isOverride = false) => {
    const { queue, currentIndex, pendingAutoGrade } = get();
    const card = queue[currentIndex];
    if (!card) return;

    const { nextState } = scheduleCard(card.fsrsState, rating);
    const updatedCard = { ...card, fsrsState: nextState, updatedAt: Date.now() };

    if (isMoveCard(card)) {
      await moveCardDB.put(updatedCard as MoveCard);
    } else {
      await questionCardDB.put(updatedCard as QuestionCard);
    }

    const result: ReviewResult = {
      id: nanoid(),
      cardId: card.id,
      cardType: isMoveCard(card) ? 'move' : 'question',
      rating,
      responseTimeMs: pendingAutoGrade?.responseTimeMs ?? 0,
      autoGraded: !isOverride,
      manualOverride: isOverride ? rating : undefined,
      reviewedAt: Date.now(),
    };
    await reviewLogDB.add(result);

    set(s => ({
      queue: s.queue.map(c => c.id === card.id ? updatedCard : c),
      currentIndex: s.currentIndex + 1,
      sessionResults: [...s.sessionResults, result],
      pendingAutoGrade: null,
      moveStartTime: null,
    }));
  },

  dismissAutoGrade: () => set({ pendingAutoGrade: null }),
  resetSession: () => set({ queue: [], currentIndex: 0, sessionResults: [], pendingAutoGrade: null }),

  // ── Editor ───────────────────────────────────

  editingLine: null,
  isDirty: false,

  setEditingLine: (line) => set({ editingLine: line, isDirty: false }),

  updateEditingLine: (patch) => set(s => ({
    editingLine: s.editingLine ? { ...s.editingLine, ...patch } : null,
    isDirty: true,
  })),

  saveEditingLine: async () => {
    const { editingLine, updateLine } = get();
    if (!editingLine) return;
    await updateLine(editingLine);
    set({ isDirty: false });
  },

  // ── UI ───────────────────────────────────────

  sidebarOpen: true,
  activeStudyId: null,
  activeDeckId: null,
  toggleSidebar: () => set(s => ({ sidebarOpen: !s.sidebarOpen })),
  setActiveStudy: (id) => set({ activeStudyId: id }),
  setActiveDeck: (id) => set({ activeDeckId: id }),
}));

// ─────────────────────────────────────────────
//  Internal helpers
// ─────────────────────────────────────────────

async function spawnMoveCards(
  line: Line,
  perMoveAnnotations?: Map<number, Annotation>,
  perMoveNags?: Map<number, string>,
  perMoveFsrs?: Map<number, FSRSCardState>,
): Promise<void> {
  if (!line.moves.length) return;
  const excluded = new Set(line.excludedMoves ?? []);

  const shouldCard = (i: number): boolean => {
    if (excluded.has(i)) return false;
    if (line.playerColor === 'both') return true;
    
    const tempChess = new Chess(line.startFen);
    for (let j = 0; j < i; j++) {
      try { tempChess.move(line.moves[j]); } catch { break; }
    }
    const isWhiteTurn = tempChess.turn() === 'w';
    
    return line.playerColor === 'white' ? isWhiteTurn : !isWhiteTurn;
  };
  const cards: MoveCard[] = line.moves
    .map((_, i) => i)
    .filter(shouldCard)
    .map(i => {
      const annot = perMoveAnnotations?.get(i) ?? emptyAnnotation();
      if (!annot.nag && perMoveNags?.get(i)) {
        annot.nag = perMoveNags.get(i);
      }
      const fsrs = perMoveFsrs?.get(i) ?? newFSRSState();
      return {
        id:            nanoid(),
        lineId:        line.id,
        moveIndex:     i,
        expectedMoves: [line.moves[i]],
        annotation:    annot,
        fsrsState:     fsrs,
        createdAt:     Date.now(),
        updatedAt:     Date.now(),
      };
    });
  if (cards.length) await moveCardDB.putMany(cards);
}

// ─────────────────────────────────────────────
//  Annotation store helpers (module-level exports)
//  These sit outside Zustand because they hit DB
//  directly and are called imperatively by the editor.
// ─────────────────────────────────────────────
import type { Annotation, CardID } from '../types';

export async function getMoveCardsForLine(lineId: string): Promise<MoveCard[]> {
  const cards = await moveCardDB.getByLine(lineId);
  // Migrate: move legacy card-level `nag` into `annotation.nag`
  const migrated = cards.map(card => {
    const cardAny = card as any;
    if (cardAny.nag && !card.annotation?.nag) {
      return { ...card, annotation: { ...card.annotation, nag: cardAny.nag } };
    }
    return card;
  });
  // Write back migrated cards
  const changed = migrated.filter((c, i) => c !== cards[i]);
  if (changed.length) {
    await moveCardDB.putMany(changed);
  }
  return migrated.sort((a, b) => a.moveIndex - b.moveIndex);
}

export async function updateMoveCardAnnotation(
  cardId: CardID,
  annotation: Annotation,
): Promise<void> {
  const card = await moveCardDB.get(cardId);
  if (!card) return;
  await moveCardDB.put({ ...card, annotation, updatedAt: Date.now() });
}

export async function getMoveCardAtIndex(
  lineId: string,
  moveIndex: number,
): Promise<MoveCard | null> {
  const cards = await moveCardDB.getByLine(lineId);
  return cards.find(c => c.moveIndex === moveIndex) ?? null;
}
