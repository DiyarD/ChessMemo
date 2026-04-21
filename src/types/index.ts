// ─────────────────────────────────────────────
//  ChessMemo · Core Domain Types
// ─────────────────────────────────────────────

// ── Primitives ────────────────────────────────

export type Color = 'white' | 'black' | 'both';
export type Square = string; // e.g. "e4"
export type SAN = string;    // Standard Algebraic Notation
export type FEN = string;
export type PGN = string;
export type CardID = string;
export type LineID = string;
export type DeckID = string;
export type StudyID = string;

// ── Annotations (arrows, highlights, notes) ──

export type ArrowColor = 'green' | 'red' | 'blue' | 'yellow' | 'orange';

export interface Arrow {
  from: Square;
  to: Square;
  color: ArrowColor;
}

export interface SquareHighlight {
  square: Square;
  color: ArrowColor;
}

export type AnnotationReveal = 'before' | 'after'; // show before move or reveal after

export interface Annotation {
  arrows: Arrow[];
  highlights: SquareHighlight[];
  note: string;           // markdown-capable text
  showEngineEval: boolean;
  reveal: AnnotationReveal;
  /** NAG symbol: "!", "?", "!?", "??", "!!", "?!" */
  nag?: string;
}

export const emptyAnnotation = (): Annotation => ({
  arrows: [],
  highlights: [],
  note: '',
  showEngineEval: false,
  reveal: 'after',
});

// ── Move Cards ────────────────────────────────
// One MoveCard = one "cloze" — the move the learner must find.
// Many MoveCards share a parent Line (the master card concept).

export interface MoveCard {
  id: CardID;
  lineId: LineID;
  /**
   * 0-based index of this move within the line's move sequence.
   * Used to reconstruct board state up to this point.
   */
  moveIndex: number;
  /** The expected SAN move(s). Multiple = acceptable alternatives (transpositions). */
  expectedMoves: SAN[];
  /** Per-move annotation shown before/after (includes NAG in annotation.nag) */
  annotation: Annotation;
  /** FSRS scheduling state — managed by fsrs module */
  fsrsState: FSRSCardState;
  createdAt: number;
  updatedAt: number;
}

// ── Question Cards ────────────────────────────
// Open-ended: auto-plays to a position, asks a question, user self-grades.

export type QuestionCardMode =
  | 'show_position'   // just display the FEN
  | 'play_last_n'     // auto-play last N moves then pause
  | 'play_full';      // play entire sequence then ask

export interface QuestionCard {
  id: CardID;
  studyId: StudyID;
  deckId: DeckID;
  mode: QuestionCardMode;
  /** FEN of the position to show (or start from for play modes) */
  fen: FEN;
  /** Moves to animate before asking (for play_last_n / play_full) */
  moves: SAN[];
  lastNMoves?: number;           // for play_last_n mode
  question: string;              // shown before reveal
  answerNote: string;            // revealed on flip
  annotation: Annotation;       // revealed with answer
  fsrsState: FSRSCardState;
  createdAt: number;
  updatedAt: number;
}

export type AnyCard = MoveCard | QuestionCard;

export function isMoveCard(card: AnyCard | null | undefined): card is MoveCard {
  return card != null && typeof card === 'object' && 'moveIndex' in card;
}

export function isQuestionCard(card: AnyCard | null | undefined): card is QuestionCard {
  return card != null && typeof card === 'object' && 'question' in card;
}

// ── Line ──────────────────────────────────────
// A Line is the "master card" containing the full move sequence.
// Its child MoveCards are the individual clozes.

export interface Line {
  id: LineID;
  studyId: StudyID;
  deckId: DeckID;
  title: string;
  /** Shown on the board before any moves — describes the task/context */
  prompt: string;
  /** e.g. "Play the topical 4.Qxd4 line" — overrides per-card if set */
  variationHint?: string;
  startFen: FEN;           // position before move[0]; default = starting position
  moves: SAN[];            // full expected move sequence
  /** Which side the learner plays */
  playerColor: Color;
  /** Move indices (0-based) that should NOT generate cards. Useful for forcing moves, book moves, etc. */
  excludedMoves: number[];
  /** ECO code tag e.g. "B90" */
  eco?: string;
  tags: string[];
  annotation: Annotation;  // line-level annotation (shown at start)
  /** ID of the parent line this variation branches from (undefined for root/main lines) */
  parentId?: LineID;
  /** 0-based index in the parent line's moves array where this variation branches.
   *  The variation's startFen equals the position BEFORE parent.moves[parentMoveIndex]. */
  parentMoveIndex?: number;
  createdAt: number;
  updatedAt: number;
}

// ── Deck ──────────────────────────────────────

export interface DeckSettings {
  /** Auto-grade timing thresholds in milliseconds */
  autoGrade: {
    easyMs: number;   // default 3000
    goodMs: number;   // default 8000
    hardMs: number;   // default 15000
    // > hardMs = Again if wrong, Hard if right-but-slow
  };
  defaultPlayerColor: Color;
  showEvalBar: boolean;
  allowTranspositions: boolean;
  hintTiers: boolean; // enable graduated hints (piece first, then full move)
}

export const defaultDeckSettings = (): DeckSettings => ({
  autoGrade: { easyMs: 3000, goodMs: 8000, hardMs: 15000 },
  defaultPlayerColor: 'white',
  showEvalBar: false,
  allowTranspositions: false,
  hintTiers: true,
});

export interface Deck {
  id: DeckID;
  studyId: StudyID;
  name: string;
  description: string;
  settings: DeckSettings;
  createdAt: number;
  updatedAt: number;
}

// ── Study ─────────────────────────────────────
// Top-level container. Importable/exportable as a unit.

export interface Study {
  id: StudyID;
  name: string;
  description: string;
  createdAt: number;
  updatedAt: number;
}

// ── FSRS ──────────────────────────────────────

export type FSRSRating = 1 | 2 | 3 | 4; // Again | Hard | Good | Easy
export type FSRSState = 'new' | 'learning' | 'review' | 'relearning';

export interface FSRSCardState {
  due: number;          // unix ms
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  state: FSRSState;
  lastReview?: number;  // unix ms
}

export const newFSRSState = (): FSRSCardState => ({
  due: Date.now(),
  stability: 0,
  difficulty: 0,
  elapsedDays: 0,
  scheduledDays: 0,
  reps: 0,
  lapses: 0,
  state: 'new',
});

// ── Review Session ────────────────────────────

export interface ReviewResult {
  id: string;
  cardId: CardID;
  cardType: 'move' | 'question';
  rating: FSRSRating;
  responseTimeMs: number;
  autoGraded: boolean;
  /** If user overrode the auto-grade */
  manualOverride?: FSRSRating;
  reviewedAt: number;
}

// ── Auto-Grade Result (shown as toast) ────────

export interface AutoGradeResult {
  rating: FSRSRating;
  responseTimeMs: number;
  reason: 'instant' | 'fast' | 'slow' | 'wrong';
}

// ── Engine ────────────────────────────────────

export interface EngineEval {
  fen: FEN;
  depth: number;
  score: { type: 'cp' | 'mate'; value: number };
  bestMove: SAN;
  pv: SAN[]; // principal variation
}

// ── Import / Export ───────────────────────────
// Portable study format (JSON envelope wrapping standard PGN + metadata)

export interface StudyExport {
  version: 1;
  exportedAt: number;
  study: Study;
  decks: Deck[];
  lines: Line[];
  moveCards: MoveCard[];
  questionCards: QuestionCard[];
}

// ── Variation Tree ────────────────────────────

export interface VariationTreeNode {
  line: Line;
  children: VariationTreeNode[];
}
