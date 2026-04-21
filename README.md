# ChessMemo

A spaced repetition app for chess preparation. Build and review your opening repertoire, training patterns, and tactical lines with scientifically-proven memory scheduling.

## Features

- **Spaced Repetition (FSRS)** — Intelligent scheduling keeps cards in long-term memory
- **Interactive Review** — Play moves on a fully interactive chessboard during reviews
- **Rating System** — FSRS scheduling with response time hints (fast = easier rating, slow/wrong = harder)
- **Multi-Level Organization** — Studies > Decks > Lines > Cards hierarchy
- **Line Editor** — Record moves, annotate with arrows/highlights/notes, add engine analysis
- **Variations** — Branch lines at any move to create alternate repertoires
- **Question Cards** — Open-ended "show position" and "play to find tactical motif" cards
- **Import/Export** — PGN import (lichess-style annotations supported), JSON export for backup/sharing
- **Stats Dashboard** — Retention rates, due forecasts, review history, streak tracking
- **Engine Integration** — Stockfish provides evaluation and move suggestions
- **Local-First** — All data stored in IndexedDB (no server required)
- **Dark Mode** — Clean, accessible dark theme

## Tech Stack

- **React 19** + **TypeScript** — UI framework
- **Vite** — Build tool
- **Zustand** — State management
- **IndexedDB (idb)** — Local persistence
- **Chess.js** — Chess logic and move validation
- **Chessground** — Interactive board UI
- **Stockfish** — WASM chess engine
- **FSRS** — Free Spaced Repetition Scheduler algorithm
- **React Router** — Navigation

## Getting Started

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

## Project Structure

```
src/
├── components/
│   ├── board/          # ChessBoard, EvalBar
│   ├── review/         # ReviewView, AutoGradeToast
│   ├── study/          # StudyEditor, DeckPanel, QuestionCardEditor,
│   │                  # AnnotationEditor, VariationTree, PGNImportModal
│   └── ui/             # Shared UI primitives (Btn, Modal, etc.)
├── db/                 # IndexedDB persistence layer
├── engine/             # Stockfish integration
├── fsrs/               # FSRS scheduling logic
├── hooks/              # useReviewSession, useChessBoard
├── pages/              # DashboardPage, LibraryPage, EditorPage,
│                      # StatsPage, QuestionEditorPage
├── store/              # Zustand global store
├── types/              # TypeScript interfaces
├── utils/              # Import/export utilities
└── workers/            # Web workers for heavy computation
```

## Concepts

### Studies, Decks, Lines, Cards

- **Study** — Top-level collection (e.g., "Sicilian Najdorf")
- **Deck** — Sub-collection within a study with settings (e.g., "White vs 1.e4")
- **Line** — Sequence of moves with metadata (title, start position, excluded moves)
- **Card** — Individual cloze cards generated from lines

Note: you can use my [repertoire generator script](https://github.com/DiyarD/Chess-Repertoire-Generator) to generate pgns that you can import to ChessMemo.

### Card Types

1. **Move Cards** — The learner plays one move against a recorded sequence
2. **Question Cards** — Open-ended: show a position, ask a question, self-grade

### Rating

During review, response time provides a hint for rating (1-4). Users can override with 1-4 keys or accept the suggested rating with Space.

## License

MIT
