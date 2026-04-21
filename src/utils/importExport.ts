// ─────────────────────────────────────────────
//  ChessMemo · Import / Export
// ─────────────────────────────────────────────

import { Chess } from 'chess.js';
import { nanoid } from 'nanoid';
import type { StudyExport, Line, StudyID, DeckID, Annotation, Arrow, SquareHighlight, Color } from '../types';
import { emptyAnnotation } from '../types';
import { exportStudy as dbExport, importStudy as dbImport } from '../db';

/**
 * pgn-parser's actual runtime types differ from @types/pgn-parser.
 * Comments are objects with optional `text` and `commands` fields,
 * NOT plain strings. Commands include [%cal], [%csl], [%clk], etc.
 */
interface PgnComment {
  text?: string;
  commands?: Array<{ key: string; values: string[] }>;
}

interface PgnMove {
  move: string;
  move_number?: number;
  comments?: PgnComment[];
  ravs?: { moves: PgnMove[] }[];
  nags?: string[];
}

interface PgnGame {
  headers?: Array<{ name: string; value: string }>;
  moves: PgnMove[];
  comments?: PgnComment[];
  comments_above_header?: PgnComment[];
  result?: string;
}

// ── JSON export ─────────────────────────────────

export async function exportStudyToFile(studyId: StudyID): Promise<void> {
  const data = await dbExport(studyId);
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob),
    download: `chessmemo-${data.study.name.replace(/\s+/g,'_')}-${Date.now()}.json`,
  });
  a.click();
  URL.revokeObjectURL(a.href);
}

// ── JSON import ─────────────────────────────────

export async function importStudyFromFile(file: File): Promise<void> {
  const data = JSON.parse(await file.text()) as StudyExport;
  if (data.version !== 1) throw new Error(`Unknown export version: ${data.version}`);
  await dbImport(data);
}

// ─────────────────────────────────────────────
//  Lichess %cal/%csl annotation parsing
//  %cal Rd2d4,Ge2e4  →  arrows (R=red, G=green, B=blue, Y=yellow)
//  %csl Gd4,Re5      →  square highlights
// ─────────────────────────────────────────────

const CGColor: Record<string, Arrow['color']> = {
  G: 'green', R: 'red', B: 'blue', Y: 'yellow',
};

// Only the 6 standard PGN suffix annotations
const NAG_SYMBOLS: Record<string, string> = {
  '$1': '!',    // good move
  '$2': '?',    // mistake
  '$3': '!!',   // brilliant
  '$4': '??',   // blunder
  '$5': '!?',   // interesting
  '$6': '?!',   // dubious
};

function nagToSymbol(nag: string): string {
  return NAG_SYMBOLS[nag] ?? '';
}

function parseAnnotationComment(comment: string): Partial<Annotation> {
  const arrows:     Arrow[]           = [];
  const highlights: SquareHighlight[] = [];

  const calMatch = comment.match(/\[%cal ([^\]]+)\]/);
  if (calMatch) {
    calMatch[1].split(',').forEach(s => {
      const color = CGColor[s[0].toUpperCase()] ?? 'green';
      const from  = s.slice(1,3).toLowerCase();
      const to    = s.slice(3,5).toLowerCase();
      if (from?.length === 2 && to?.length === 2) arrows.push({ from, to, color });
    });
  }

  const cslMatch = comment.match(/\[%csl ([^\]]+)\]/);
  if (cslMatch) {
    cslMatch[1].split(',').forEach(s => {
      const color  = CGColor[s[0].toUpperCase()] ?? 'green';
      const square = s.slice(1,3).toLowerCase();
      if (square?.length === 2) highlights.push({ square, color });
    });
  }

  // Strip Lichess markup from the human-readable note
  const note = comment
    .replace(/\[%cal [^\]]+\]/g, '')
    .replace(/\[%csl [^\]]+\]/g, '')
    .replace(/\[%clk [^\]]+\]/g, '')
    .replace(/\[%emt [^\]]+\]/g, '')
    .replace(/\$\d+/g, '')
    .trim();

  return { arrows, highlights, note };
}



// ─────────────────────────────────────────────
//  PGN Import
//  Returns { lines, moveCardAnnotations } where
//  moveCardAnnotations maps moveIndex → Annotation
//  for lines that had %cal/%csl comments.
// ─────────────────────────────────────────────

export interface ImportedLine {
  line:        Line;
  /** Per-move annotations extracted from PGN comments, keyed by moveIndex */
  perMoveAnnotations: Map<number, Annotation>;
  /** NAG symbols (!, ?, !?, ??, !!, ?!) keyed by moveIndex */
  perMoveNags: Map<number, string>;
}

/** Convert pgn-parser comment objects to a single string with [%cal]/[%csl] markup */
function pgnCommentsToString(comments: PgnComment[]): string {
  const parts: string[] = [];
  for (const c of comments) {
    // Text comment
    if (c.text) parts.push(c.text);
    // Command comments: [%cal Ge2e4], [%csl Re4], [%clk 1:00:00], etc.
    if (c.commands?.length) {
      for (const cmd of c.commands) {
        parts.push(`[%${cmd.key} ${cmd.values.join(',')}]`);
      }
    }
  }
  return parts.join('\n');
}

function buildImportedLines(
  parsedGames: PgnGame[],
  deckId: DeckID,
  studyId: StudyID,
  playerColor: Color,
): ImportedLine[] {
  const result: ImportedLine[] = [];

  for (const game of parsedGames) {
    try {
      const moves = game.moves;
      if (!moves?.length) continue;

      // Build headers map
      const h: Record<string, string> = {};
      game.headers?.forEach(hdr => { h[hdr.name] = hdr.value; });

      // Build title
      const white = h['White'] ?? '';
      const black = h['Black'] ?? '';
      const chap = h['ChapterName'] ?? '';
      let title = chap || [white, black].filter(Boolean).join(' vs ');
      if (!title) title = [h['Event'], h['Round'], h['Date']].filter(Boolean).join(' · ') || 'Imported game';

      // Extract main-line SAN moves — strip leading '...' and suffix annotations (!, ?, !?, ??, !!, ?!)
      const sans: string[] = [];
      const perMoveNags = new Map<number, string>();

      for (const m of moves) {
        let raw = m.move.startsWith('...') ? m.move.slice(3) : m.move;
        // Extract suffix annotation from the move string (pgn-parser includes it in the move)
        const suffixMatch = raw.match(/^(.+?)([!?]{1,2})$/);
        if (suffixMatch) {
          sans.push(suffixMatch[1]);
          perMoveNags.set(sans.length - 1, suffixMatch[2]);
        } else {
          sans.push(raw);
        }
      }

      // Validate moves with chess.js
      const chess = new Chess();
      for (const san of sans) {
        try { chess.move(san); } catch { /* skip invalid */ }
      }

      // Build per-move annotations for main line
      const perMoveAnnotations = new Map<number, Annotation>();

      moves.forEach((moveObj, idx) => {
        if (!moveObj.comments?.length && !moveObj.nags?.length) return;
        if (moveObj.comments?.length) {
          const combinedText = pgnCommentsToString(moveObj.comments);
          const parsed = parseAnnotationComment(combinedText);
          if (parsed.arrows?.length || parsed.highlights?.length || parsed.note) {
            perMoveAnnotations.set(idx, {
              arrows: parsed.arrows ?? [],
              highlights: parsed.highlights ?? [],
              note: parsed.note ?? '',
              showEngineEval: false,
              reveal: 'after',
              nag: perMoveNags.get(idx),
            });
          }
        }
        // Also include $N NAGs from pgn-parser (separate from suffix)
        if (moveObj.nags?.length) {
          const existing = perMoveNags.get(idx) ?? '';
          perMoveNags.set(idx, existing + moveObj.nags.map(nagToSymbol).join(''));
          // Ensure NAG is also in the annotation
          const existingAnnot = perMoveAnnotations.get(idx);
          if (existingAnnot || perMoveNags.get(idx)) {
            perMoveAnnotations.set(idx, {
              arrows: existingAnnot?.arrows ?? [],
              highlights: existingAnnot?.highlights ?? [],
              note: existingAnnot?.note ?? '',
              showEngineEval: false,
              reveal: 'after',
              nag: perMoveNags.get(idx),
            });
          }
        }
      });

      // Handle pre-move comments
      const lineAnnot = emptyAnnotation();
      if (game.comments?.length) {
        const preMoveText = pgnCommentsToString(game.comments);
        const parsed = parseAnnotationComment(preMoveText);
        if (parsed.note) lineAnnot.note = parsed.note;
      }
      if (game.comments_above_header?.length) {
        const aboveText = pgnCommentsToString(game.comments_above_header);
        const parsed = parseAnnotationComment(aboveText);
        if (parsed.note) {
          lineAnnot.note = lineAnnot.note ? lineAnnot.note + '\n' + parsed.note : parsed.note;
        }
      }

      result.push({
        line: {
          id: nanoid(),
          deckId,
          studyId,
          title,
          prompt: '',
          startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
          moves: sans,
          playerColor,
          excludedMoves: [],
          eco: h['ECO'] ?? undefined,
          tags: ['imported'],
          annotation: lineAnnot,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
        perMoveAnnotations,
        perMoveNags,
      });

      // ── Import variations as separate lines ──
      const variationLines = extractVariations(moves, title, deckId, studyId, h, playerColor);
      result.push(...variationLines);
    } catch (err) {
      console.warn('[PGN import] Failed:', err);
    }
  }

  return result;
}

/**
 * Extract variations from PGN as separate Lines.
 * Each variation starts from the position BEFORE the branch move.
 */
function extractVariations(
  pgnMoves: PgnMove[],
  baseTitle: string,
  deckId: DeckID,
  studyId: StudyID,
  headers: Record<string, string>,
  playerColor: Color,
): ImportedLine[] {
  const results: ImportedLine[] = [];

  function findVariations(moves: PgnMove[], parentSans: string[]) {
    for (let i = 0; i < moves.length; i++) {
      const m = moves[i];
      let raw = m.move.startsWith('...') ? m.move.slice(3) : m.move;
      const suffixMatch = raw.match(/^(.+?)([!?]{1,2})$/);
      const san = suffixMatch ? suffixMatch[1] : raw;

      const preMoveChess = new Chess();
      for (const s of parentSans) {
        try { preMoveChess.move(s); } catch { break; }
      }

      if (m.ravs?.length) {
        for (const rav of m.ravs) {
          const varSans: string[] = [];
          const varNagsLocal = new Map<number, string>();
          for (let vi = 0; vi < rav.moves.length; vi++) {
            const vm = rav.moves[vi];
            let vraw = vm.move.startsWith('...') ? vm.move.slice(3) : vm.move;
            const vSuffixMatch = vraw.match(/^(.+?)([!?]{1,2})$/);
            if (vSuffixMatch) {
              varSans.push(vSuffixMatch[1]);
              varNagsLocal.set(vi, vSuffixMatch[2]);
            } else {
              varSans.push(vraw);
            }
          }
          if (!varSans.length) continue;

          // Accept valid prefix only - don't require full sequence to be playable
          const validSans: string[] = [];
          const testChess = new Chess(preMoveChess.fen());
          for (const vs of varSans) {
            try { testChess.move(vs); validSans.push(vs); } catch { break; }
          }
          if (!validSans.length) continue;

          const varAnnotations = new Map<number, Annotation>();
          const varNags = varNagsLocal;
          rav.moves.forEach((vm, vi) => {
            if (!vm.comments?.length && !vm.nags?.length) return;
            if (vm.comments?.length) {
              const text = pgnCommentsToString(vm.comments);
              const parsed = parseAnnotationComment(text);
              if (parsed.arrows?.length || parsed.highlights?.length || parsed.note) {
                varAnnotations.set(vi, {
                  arrows: parsed.arrows ?? [],
                  highlights: parsed.highlights ?? [],
                  note: parsed.note ?? '',
                  showEngineEval: false,
                  reveal: 'after',
                  nag: varNags.get(vi),
                });
              }
            }
            if (vm.nags?.length) {
              const existing = varNags.get(vi) ?? '';
              varNags.set(vi, existing + vm.nags.map(nagToSymbol).join(''));
              const existingAnnot = varAnnotations.get(vi);
              if (existingAnnot || varNags.get(vi)) {
                varAnnotations.set(vi, {
                  arrows: existingAnnot?.arrows ?? [],
                  highlights: existingAnnot?.highlights ?? [],
                  note: existingAnnot?.note ?? '',
                  showEngineEval: false,
                  reveal: 'after',
                  nag: varNags.get(vi),
                });
              }
            }
          });

          if (m.comments?.length) {
            const branchText = pgnCommentsToString(m.comments);
            const branchParsed = parseAnnotationComment(branchText);
            if (branchParsed.arrows?.length || branchParsed.highlights?.length) {
              const existing = varAnnotations.get(0) ?? { arrows: [], highlights: [], note: '', showEngineEval: false, reveal: 'after' as const };
              varAnnotations.set(0, {
                arrows: [...existing.arrows, ...branchParsed.arrows!],
                highlights: [...existing.highlights, ...branchParsed.highlights!],
                note: existing.note,
                showEngineEval: false,
                reveal: 'after',
              });
            }
          }

          results.push({
            line: {
              id: nanoid(),
              deckId,
              studyId,
              title: `${baseTitle} — variation after ${parentSans.length} moves`,
              prompt: '',
              startFen: preMoveChess.fen(),
              moves: validSans,
              playerColor,
              excludedMoves: [],
              eco: headers['ECO'] ?? undefined,
              tags: ['imported', 'variation'],
              annotation: emptyAnnotation(),
              createdAt: Date.now(),
              updatedAt: Date.now(),
            },
            perMoveAnnotations: varAnnotations,
            perMoveNags: varNags,
          });

          findVariations(rav.moves, [...parentSans]);
        }
      }

      if (san) {
        parentSans.push(san);
      }
    }
  }

  findVariations(pgnMoves, []);
  return results;
}

export async function importPGN(
  pgn: string,
  deckId: DeckID,
  studyId: StudyID,
  playerColor: Color = 'both',
): Promise<ImportedLine[]> {
  const worker = new Worker(
    new URL('../workers/pgnParser.worker.ts', import.meta.url),
    { type: 'module' },
  );

  return new Promise<ImportedLine[]>((resolve, reject) => {
    worker.onmessage = (e: MessageEvent) => {
      worker.terminate();
      if (e.data.success) {
        const lines = buildImportedLines(e.data.result, deckId, studyId, playerColor);
        resolve(lines);
      } else {
        reject(new Error(e.data.error));
      }
    };
    worker.onerror = (err) => {
      worker.terminate();
      reject(err);
    };
    worker.postMessage({ pgn });
  });
}

// ── PGN export ──────────────────────────────────

export function lineToPGN(line: Line, variations?: Line[]): string {
  const childVariations = variations
    ? variations.filter(v => v.parentId === line.id)
    : [];

  const chess = new Chess(line.startFen);
  if (line.eco)    chess.header('ECO', line.eco);
  if (line.prompt) chess.header('ChessMemo-Prompt', line.prompt);
  if (line.title)  chess.header('Title', line.title);

  let pgn = '';
  let moveNumber = chess.turn() === 'w'
    ? parseInt(line.startFen.split(' ')[5] || '1', 10)
    : parseInt(line.startFen.split(' ')[5] || '1', 10);
  const isBlackFirst = chess.turn() === 'b';

  for (let i = 0; i < line.moves.length; i++) {
    const move = line.moves[i];
    const isWhite = (isBlackFirst ? i % 2 === 1 : i % 2 === 0);

    if (isWhite) {
      pgn += `${moveNumber}. `;
    } else {
      pgn += `${moveNumber}... `;
    }

    pgn += move;

    const childVars = childVariations.filter(v => v.parentMoveIndex === i);
    for (const child of childVars) {
      pgn += ` (${child.moves.join(' ')})`;
    }

    if (!isWhite) moveNumber++;
  }

  pgn += ' *';

  return pgn;
}

// ── Clipboard ───────────────────────────────────

export async function copyFENToClipboard(fen: string) {
  await navigator.clipboard.writeText(fen);
}
export async function pasteFENFromClipboard(): Promise<string | null> {
  try {
    const t = await navigator.clipboard.readText();
    return t.split('/').length >= 7 ? t.trim() : null;
  } catch { return null; }
}
