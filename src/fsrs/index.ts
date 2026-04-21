// ─────────────────────────────────────────────
//  ChessMemo · FSRS Integration
//  Wraps ts-fsrs with our domain types.
//  All scheduling decisions flow through here.
// ─────────────────────────────────────────────

import { FSRS, createEmptyCard, Rating, type Card as TSFSRSCard, type RecordLog } from 'ts-fsrs';
import type { FSRSCardState, FSRSRating } from '../types';

// Singleton FSRS instance — parameters tunable via settings in the future
const fsrs = new FSRS({});

// ── Mapping between our types and ts-fsrs types ──

export function toTSFSRS(state: FSRSCardState): TSFSRSCard {
  const base = createEmptyCard();
  return {
    ...base,
    due: new Date(state.due),
    stability: state.stability,
    difficulty: state.difficulty,
    elapsed_days: state.elapsedDays,
    scheduled_days: state.scheduledDays,
    reps: state.reps,
    lapses: state.lapses,
    state: mapState(state.state),
    last_review: state.lastReview ? new Date(state.lastReview) : undefined,
  };
}

export function fromTSFSRS(card: TSFSRSCard): FSRSCardState {
  return {
    due: card.due.getTime(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsedDays: card.elapsed_days,
    scheduledDays: card.scheduled_days,
    reps: card.reps,
    lapses: card.lapses,
    state: reverseMapState(card.state),
    lastReview: card.last_review?.getTime(),
  };
}

function mapState(s: FSRSCardState['state']): TSFSRSCard['state'] {
  const map = { new: 0, learning: 1, review: 2, relearning: 3 } as const;
  return map[s] as TSFSRSCard['state'];
}

function reverseMapState(s: TSFSRSCard['state']): FSRSCardState['state'] {
  const map = ['new', 'learning', 'review', 'relearning'] as const;
  return map[s as number];
}

export function toRating(r: FSRSRating): Rating {
  return r as unknown as Rating; // 1=Again 2=Hard 3=Good 4=Easy — identical mapping
}

// ── Core scheduling ───────────────────────────

export interface ScheduleResult {
  nextState: FSRSCardState;
  /** Preview of all four possible next states (for manual override UI) */
  allOptions: Record<FSRSRating, FSRSCardState>;
}

export function scheduleCard(current: FSRSCardState, rating: FSRSRating): ScheduleResult {
  const card = toTSFSRS(current);
  const now = new Date();
  const log: RecordLog = fsrs.repeat(card, now);

  const allOptions = {
    1: fromTSFSRS(log[Rating.Again].card),
    2: fromTSFSRS(log[Rating.Hard].card),
    3: fromTSFSRS(log[Rating.Good].card),
    4: fromTSFSRS(log[Rating.Easy].card),
  } as Record<FSRSRating, FSRSCardState>;

  return {
    nextState: allOptions[rating],
    allOptions,
  };
}

// ── Auto-grading ──────────────────────────────
// Determines FSRS rating from response time. Wrong moves always = Again (1).

export interface AutoGradeThresholds {
  easyMs: number;
  goodMs: number;
  hardMs: number;
}

export function autoGrade(
  responseTimeMs: number,
  correct: boolean,
  thresholds: AutoGradeThresholds,
): FSRSRating {
  if (!correct) return 1; // Again
  if (responseTimeMs <= thresholds.easyMs) return 4;  // Easy
  if (responseTimeMs <= thresholds.goodMs) return 3;  // Good
  if (responseTimeMs <= thresholds.hardMs) return 2;  // Hard
  return 2; // Hard — right but slow
}

// ── Due-count helpers ─────────────────────────

export function isDue(state: FSRSCardState): boolean {
  return state.due <= Date.now();
}

export function daysUntilDue(state: FSRSCardState): number {
  return Math.max(0, Math.ceil((state.due - Date.now()) / 86_400_000));
}

// ── Retrievability (forgetting curve estimate) ─

export function retrievability(state: FSRSCardState): number {
  if (state.stability === 0) return 0;
  const elapsed = (Date.now() - (state.lastReview ?? state.due)) / 86_400_000;
  return Math.pow(1 + elapsed / (9 * state.stability), -1);
}
