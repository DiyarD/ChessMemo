// ─────────────────────────────────────────────
//  ChessMemo · IndexedDB Persistence Layer
//  Wraps idb with typed store accessors.
//  All stores are keyed by their `id` field.
// ─────────────────────────────────────────────

import { openDB, type IDBPDatabase } from 'idb';
import type {
  Study, Deck, Line,
  MoveCard, QuestionCard, ReviewResult,
  StudyID, DeckID, LineID, CardID,
  StudyExport,
} from '../types';

const DB_NAME = 'chessmemo';
const DB_VERSION = 2;

type ChessMemoDB = {
  studies: { key: string; value: Study };
  decks:   { key: string; value: Deck;   indexes: { byStudy: string } };
  lines:   { key: string; value: Line;   indexes: { byDeck: string; byStudy: string; byParent: string } };
  moveCards:     { key: string; value: MoveCard;     indexes: { byLine: string } };
  questionCards: { key: string; value: QuestionCard; indexes: { byDeck: string } };
  reviewLog:     { key: string; value: ReviewResult; indexes: { byCard: string; byDate: number } };
};

let _db: IDBPDatabase<ChessMemoDB> | null = null;

async function getDB(): Promise<IDBPDatabase<ChessMemoDB>> {
  if (_db) return _db;
  _db = await openDB<ChessMemoDB>(DB_NAME, DB_VERSION, {
    upgrade(db, _oldVersion) {
      // Studies
      if (!db.objectStoreNames.contains('studies')) {
        db.createObjectStore('studies', { keyPath: 'id' });
      }

      // Decks
      if (!db.objectStoreNames.contains('decks')) {
        const deckStore = db.createObjectStore('decks', { keyPath: 'id' });
        deckStore.createIndex('byStudy', 'studyId');
      }

      // Lines
      if (!db.objectStoreNames.contains('lines')) {
        const lineStore = db.createObjectStore('lines', { keyPath: 'id' });
        lineStore.createIndex('byDeck', 'deckId');
        lineStore.createIndex('byStudy', 'studyId');
        lineStore.createIndex('byParent', 'parentId');
      } else {
        // Migration: existing DB from v1 — add byParent index
        const lineStore = db.transaction('lines', 'versionchange').store;
        if (!lineStore.indexNames.contains('byParent')) {
          lineStore.createIndex('byParent', 'parentId');
        }
      }

      // Move Cards
      if (!db.objectStoreNames.contains('moveCards')) {
        const moveCardStore = db.createObjectStore('moveCards', { keyPath: 'id' });
        moveCardStore.createIndex('byLine', 'lineId');
      }

      // Question Cards
      if (!db.objectStoreNames.contains('questionCards')) {
        const qCardStore = db.createObjectStore('questionCards', { keyPath: 'id' });
        qCardStore.createIndex('byDeck', 'deckId');
      }

      // Review Log
      if (!db.objectStoreNames.contains('reviewLog')) {
        const reviewStore = db.createObjectStore('reviewLog', { keyPath: 'id' });
        reviewStore.createIndex('byCard', 'cardId');
        reviewStore.createIndex('byDate', 'reviewedAt');
      }
    },
  });
  return _db;
}

// ── Studies ───────────────────────────────────

export const studyDB = {
  getAll: async (): Promise<Study[]> => (await getDB()).getAll('studies'),
  get: async (id: StudyID): Promise<Study | undefined> => (await getDB()).get('studies', id),
  put: async (study: Study): Promise<void> => { await (await getDB()).put('studies', study); },
  delete: async (id: StudyID): Promise<void> => { await (await getDB()).delete('studies', id); },
};

// ── Decks ─────────────────────────────────────

export const deckDB = {
  getAll: async (): Promise<Deck[]> => (await getDB()).getAll('decks'),
  get: async (id: DeckID): Promise<Deck | undefined> => (await getDB()).get('decks', id),
  getByStudy: async (studyId: StudyID): Promise<Deck[]> =>
    (await getDB()).getAllFromIndex('decks', 'byStudy', studyId),
  put: async (deck: Deck): Promise<void> => { await (await getDB()).put('decks', deck); },
  delete: async (id: DeckID): Promise<void> => { await (await getDB()).delete('decks', id); },
  deleteByStudy: async (studyId: StudyID): Promise<void> => {
    const db = await getDB();
    const decks = await db.getAllFromIndex('decks', 'byStudy', studyId);
    if (!decks.length) return;
    const tx = db.transaction('decks', 'readwrite');
    await Promise.all([...decks.map(d => tx.store.delete(d.id)), tx.done]);
  },
};

// ── Lines ─────────────────────────────────────

export const lineDB = {
  getAll: async (): Promise<Line[]> => (await getDB()).getAll('lines'),
  get: async (id: LineID): Promise<Line | undefined> => (await getDB()).get('lines', id),
  getByDeck: async (deckId: DeckID): Promise<Line[]> =>
    (await getDB()).getAllFromIndex('lines', 'byDeck', deckId),
  getByStudy: async (studyId: StudyID): Promise<Line[]> =>
    (await getDB()).getAllFromIndex('lines', 'byStudy', studyId),
  getByParent: async (parentId: LineID): Promise<Line[]> =>
    (await getDB()).getAllFromIndex('lines', 'byParent', parentId),
  put: async (line: Line): Promise<void> => { await (await getDB()).put('lines', line); },
  delete: async (id: LineID): Promise<void> => { await (await getDB()).delete('lines', id); },
  deleteByDeck: async (deckId: DeckID): Promise<void> => {
    const db = await getDB();
    const lines = await db.getAllFromIndex('lines', 'byDeck', deckId);
    if (!lines.length) return;
    const tx = db.transaction('lines', 'readwrite');
    await Promise.all([...lines.map(l => tx.store.delete(l.id)), tx.done]);
  },
  deleteByStudy: async (studyId: StudyID): Promise<void> => {
    const db = await getDB();
    const lines = await db.getAllFromIndex('lines', 'byStudy', studyId);
    if (!lines.length) return;
    const tx = db.transaction('lines', 'readwrite');
    await Promise.all([...lines.map(l => tx.store.delete(l.id)), tx.done]);
  },
};

// ── Move Cards ────────────────────────────────

export const moveCardDB = {
  get: async (id: CardID): Promise<MoveCard | undefined> => (await getDB()).get('moveCards', id),
  getByLine: async (lineId: LineID): Promise<MoveCard[]> =>
    (await getDB()).getAllFromIndex('moveCards', 'byLine', lineId),
  getDue: async (): Promise<MoveCard[]> => {
    const all = await (await getDB()).getAll('moveCards');
    const now = Date.now();
    return all.filter(c => c.fsrsState.due <= now).sort((a, b) => a.fsrsState.due - b.fsrsState.due);
  },
  put: async (card: MoveCard): Promise<void> => { await (await getDB()).put('moveCards', card); },
  putMany: async (cards: MoveCard[]): Promise<void> => {
    const db = await getDB();
    const tx = db.transaction('moveCards', 'readwrite');
    await Promise.all([...cards.map(c => tx.store.put(c)), tx.done]);
  },
  delete: async (id: CardID): Promise<void> => { await (await getDB()).delete('moveCards', id); },
  deleteByLine: async (lineId: LineID): Promise<void> => {
    const db = await getDB();
    const cards = await db.getAllFromIndex('moveCards', 'byLine', lineId);
    const tx = db.transaction('moveCards', 'readwrite');
    await Promise.all([...cards.map(c => tx.store.delete(c.id)), tx.done]);
  },
  deleteByDeck: async (deckId: DeckID): Promise<void> => {
    const db = await getDB();
    const lines = await db.getAllFromIndex('lines', 'byDeck', deckId);
    if (!lines.length) return;
    const lineIds = new Set(lines.map(l => l.id));
    const allCards = await db.getAll('moveCards');
    const cardsToDelete = allCards.filter(c => lineIds.has(c.lineId));
    if (!cardsToDelete.length) return;
    const tx = db.transaction('moveCards', 'readwrite');
    await Promise.all([...cardsToDelete.map(c => tx.store.delete(c.id)), tx.done]);
  },
  deleteByStudy: async (studyId: StudyID): Promise<void> => {
    const db = await getDB();
    const lines = await db.getAllFromIndex('lines', 'byStudy', studyId);
    if (!lines.length) return;
    const lineIds = new Set(lines.map(l => l.id));
    const allCards = await db.getAll('moveCards');
    const cardsToDelete = allCards.filter(c => lineIds.has(c.lineId));
    if (!cardsToDelete.length) return;
    const tx = db.transaction('moveCards', 'readwrite');
    await Promise.all([...cardsToDelete.map(c => tx.store.delete(c.id)), tx.done]);
  },
};

// ── Question Cards ────────────────────────────

export const questionCardDB = {
  get: async (id: CardID): Promise<QuestionCard | undefined> => (await getDB()).get('questionCards', id),
  getByDeck: async (deckId: DeckID): Promise<QuestionCard[]> =>
    (await getDB()).getAllFromIndex('questionCards', 'byDeck', deckId),
  getDue: async (): Promise<QuestionCard[]> => {
    const all = await (await getDB()).getAll('questionCards');
    const now = Date.now();
    return all.filter(c => c.fsrsState.due <= now).sort((a, b) => a.fsrsState.due - b.fsrsState.due);
  },
  put: async (card: QuestionCard): Promise<void> => { await (await getDB()).put('questionCards', card); },
  delete: async (id: CardID): Promise<void> => { await (await getDB()).delete('questionCards', id); },
  deleteByDeck: async (deckId: DeckID): Promise<void> => {
    const db = await getDB();
    const cards = await db.getAllFromIndex('questionCards', 'byDeck', deckId);
    if (!cards.length) return;
    const tx = db.transaction('questionCards', 'readwrite');
    await Promise.all([...cards.map(c => tx.store.delete(c.id)), tx.done]);
  },
  deleteByStudy: async (studyId: StudyID): Promise<void> => {
    const db = await getDB();
    const decks = await db.getAllFromIndex('decks', 'byStudy', studyId);
    if (!decks.length) return;
    const deckIds = new Set(decks.map(d => d.id));
    const allCards = await db.getAll('questionCards');
    const cardsToDelete = allCards.filter(c => deckIds.has(c.deckId));
    if (!cardsToDelete.length) return;
    const tx = db.transaction('questionCards', 'readwrite');
    await Promise.all([...cardsToDelete.map(c => tx.store.delete(c.id)), tx.done]);
  },
};

// ── Review Log ────────────────────────────────

export const reviewLogDB = {
  add: async (result: ReviewResult): Promise<void> => { await (await getDB()).put('reviewLog', result); },
  getByCard: async (cardId: CardID): Promise<ReviewResult[]> =>
    (await getDB()).getAllFromIndex('reviewLog', 'byCard', cardId),
  getAll: async (): Promise<ReviewResult[]> => (await getDB()).getAll('reviewLog'),
};

// ── Import / Export ───────────────────────────

export async function exportStudy(studyId: StudyID): Promise<StudyExport> {
  const [study, decks, lines] = await Promise.all([
    studyDB.get(studyId),
    deckDB.getByStudy(studyId),
    lineDB.getByStudy(studyId),
  ]);
  if (!study) throw new Error(`Study ${studyId} not found`);

  const moveCards = (await Promise.all(lines.map(l => moveCardDB.getByLine(l.id)))).flat();
  const questionCards = (await Promise.all(decks.map(d => questionCardDB.getByDeck(d.id)))).flat();

  return { version: 1, exportedAt: Date.now(), study, decks, lines, moveCards, questionCards };
}

export async function importStudy(data: StudyExport): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(
    ['studies', 'decks', 'lines', 'moveCards', 'questionCards'],
    'readwrite',
  );
  await Promise.all([
    tx.objectStore('studies').put(data.study),
    ...data.decks.map(d => tx.objectStore('decks').put(d)),
    ...data.lines.map(l => tx.objectStore('lines').put(l)),
    ...data.moveCards.map(c => tx.objectStore('moveCards').put(c)),
    ...data.questionCards.map(c => tx.objectStore('questionCards').put(c)),
    tx.done,
  ]);
}
