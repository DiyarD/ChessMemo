// ─────────────────────────────────────────────
//  ChessMemo · Stockfish Engine Service
//  Proper UCI protocol:
//   uci → uciok
//   isready → readyok          (after uci)
//   ucinewgame
//   isready → readyok          (MUST wait before go)
//   position fen …
//   go depth N
//   bestmove …                 (MUST receive before next go)
//
//  The "unreachable" WASM crash is caused by sending
//  a new `go` while a search is still running. We fix
//  this with a strict ready-gate: every search waits
//  for readyok before issuing position+go, and stop()
//  waits for bestmove before resolving.
// ─────────────────────────────────────────────

import type { EngineEval, FEN } from '../types';

class EngineService {
  private worker:       Worker | null        = null;
  private initPromise:  Promise<void> | null = null;
  // Single message handler slot — only one search runs at a time
  private onLine:       ((line: string) => void) | null = null;
  private _searching    = false;

  // ── Boot ─────────────────────────────────────

  init(): Promise<void> {
    if (this.initPromise) return this.initPromise;
    this.initPromise = new Promise<void>((resolve, reject) => {
      try {
        this.worker = new Worker('/stockfish.js');
        this.worker.onerror = (e) => {
          this.initPromise = null;
          reject(new Error(`Stockfish worker error: ${e.message ?? 'unknown'}`));
        };
        this.worker.onmessage = (e: MessageEvent<string>) => {
          const line = typeof e.data === 'string' ? e.data : String(e.data ?? '');
          this.onLine?.(line);
        };

        // Boot sequence: uci → uciok → isready → readyok
        this.onLine = (line) => {
          if (line === 'uciok') {
            this.send('isready');
          } else if (line === 'readyok') {
            this.onLine = null;
            resolve();
          }
        };
        this.send('uci');
      } catch (err) {
        this.initPromise = null;
        reject(err);
      }
    });
    return this.initPromise;
  }

  private async ready(): Promise<boolean> {
    try   { await this.init(); return true; }
    catch { console.warn('[engine] Stockfish unavailable'); return false; }
  }

  private send(cmd: string) { this.worker?.postMessage(cmd); }

  // Wait for readyok — ensures engine flushed all pending work
  private waitReady(): Promise<void> {
    return new Promise(resolve => {
      this.onLine = (line) => { if (line === 'readyok') { this.onLine = null; resolve(); } };
      this.send('isready');
    });
  }

  // ── Stop ──────────────────────────────────────

  /**
   * Gracefully stop a running search.
   * Sends "stop" and waits for the bestmove reply so the engine
   * is truly idle before the next command.
   */
  stop(): Promise<void> {
    if (!this._searching) return Promise.resolve();
    return new Promise(resolve => {
      const prev = this.onLine;
      this.onLine = (line) => {
        if (line.startsWith('bestmove')) {
          this._searching = false;
          this.onLine = null;
          resolve();
        } else {
          prev?.(line); // pass info lines to the original handler while draining
        }
      };
      this.send('stop');
    });
  }

  destroy() {
    this.worker?.terminate();
    this.worker      = null;
    this.initPromise = null;
    this._searching  = false;
    this.onLine      = null;
  }

  get isAnalyzing() { return this._searching; }

  // ── One-shot analysis ─────────────────────────

  async analyze(fen: FEN, depth = 18): Promise<EngineEval | null> {
    if (!await this.ready()) return null;
    await this.stop();

    this.send('ucinewgame');
    await this.waitReady();

    return new Promise(resolve => {
      let latest: Partial<EngineEval> = { fen };
      this._searching = true;
      this.onLine = (line) => {
        if (line.startsWith('info depth')) {
          const p = parseLine(line, fen);
          if (p) latest = { ...latest, ...p };
        }
        if (line.startsWith('bestmove')) {
          this._searching = false;
          this.onLine = null;
          resolve({ ...latest, bestMove: line.split(' ')[1] } as EngineEval);
        }
      };
      this.send(`position fen ${fen}`);
      this.send(`go depth ${depth}`);
    });
  }

  // ── Streaming eval bar ────────────────────────

  startStreaming(
    fen: FEN,
    onEval: (e: Partial<EngineEval>) => void,
    maxDepth = 18,
  ): () => void {
    let cancelled = false;

    (async () => {
      if (!await this.ready()) return;
      if (cancelled) return;
      await this.stop();
      if (cancelled) return;

      this.send('ucinewgame');
      await this.waitReady();
      if (cancelled) return;

      this._searching = true;
      this.onLine = (line) => {
        if (cancelled) return;
        if (line.startsWith('info depth')) {
          const p = parseLine(line, fen);
          if (p) onEval(p);
        }
        if (line.startsWith('bestmove')) {
          this._searching = false;
          if (!cancelled) this.onLine = null;
        }
      };
      this.send(`position fen ${fen}`);
      this.send(`go depth ${maxDepth}`);
    })();

    return async () => {
      cancelled = true;
      await this.stop();
    };
  }

  // ── Multi-PV top moves with evals ───────────────

  async getBestMoves(fen: FEN, count = 3, depth = 15): Promise<Array<{ uci: string; cp: number | null; mate: number | null }>> {
    if (!await this.ready()) return [];
    await this.stop();

    this.send('ucinewgame');
    await this.waitReady();

    return new Promise(resolve => {
      interface MoveInfo { uci: string; cp: number | null; mate: number | null }
      const moves: MoveInfo[] = [];
      this._searching = true;
      this.send(`setoption name MultiPV value ${count}`);
      this.onLine = (line) => {
        // Parse eval from info lines
        if (line.startsWith('info depth') && line.includes('multipv')) {
          const mp = line.match(/multipv (\d+)/);
          if (!mp) return;
          const idx = parseInt(mp[1]) - 1;
          const cpMatch = line.match(/score cp (-?\d+)/);
          const mateMatch = line.match(/score mate (-?\d+)/);
          const pvMatch = line.match(/ pv (\S+)/);
          if (!moves[idx]) moves[idx] = { uci: '', cp: null, mate: null };
          if (pvMatch) moves[idx].uci = pvMatch[1];
          if (cpMatch) moves[idx].cp = +cpMatch[1];
          if (mateMatch) moves[idx].mate = +mateMatch[1];
        }
        if (line.startsWith('bestmove')) {
          this._searching = false;
          this.onLine = null;
          this.send('setoption name MultiPV value 1');
          resolve(moves.filter(m => m.uci));
        }
      };
      this.send(`position fen ${fen}`);
      this.send(`go depth ${depth}`);
    });
  }
}

function parseLine(line: string, fen: FEN): Partial<EngineEval> | null {
  const dm = line.match(/depth (\d+)/); if (!dm) return null;
  const pv = line.match(/ pv (.+)/)?.[1].trim().split(' ') ?? [];
  const cp = line.match(/score cp (-?\d+)/);
  const mt = line.match(/score mate (-?\d+)/);
  const bm = pv[0] ?? '';
  if (cp) return { fen, depth: +dm[1], score: { type: 'cp',   value: +cp[1] }, bestMove: bm, pv };
  if (mt) return { fen, depth: +dm[1], score: { type: 'mate', value: +mt[1] }, bestMove: bm, pv };
  return null;
}

export const engine = new EngineService();
