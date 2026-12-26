/** The daily goals that get a collection mastered by a given day: the reverse
 *  question to forecast.ts, answered by trying paces with it. */

import { forecastMastery, type ForecastBudget, type ForecastRates } from "./forecast";
import type { TraceCandidate } from "./types";

/** One step up in pace, in the shape of the goal presets. */
const PACE_STEP: ForecastBudget = { read: 10, review: 10, quiz: 5 };
/** The most a day we suggest: twice the "Intense" preset. */
const MAX_STEPS = 8;

export type PaceForDate =
  | { kind: "done" }
  /** `finishDays` is the later end of the forecast at this pace. */
  | { kind: "pace"; budget: ForecastBudget; finishDays: number }
  /** Null when even the top pace takes longer than the forecast looks ahead. */
  | { kind: "tooSoon"; earliestDays: number | null };

/** The lightest pace that finishes within `days`. `candidates` are one
 *  collection's terms. */
export function paceForDate(
  candidates: TraceCandidate[],
  days: number,
  rates: ForecastRates,
  now: Date,
): PaceForDate {
  if (candidates.every((c) => c.markedKnownAt !== null || c.everMasteredAt !== null)) {
    return { kind: "done" };
  }

  const finishAt = (steps: number, horizonDays?: number) => {
    const forecast = forecastMastery(candidates, budgetFor(steps), rates, now, horizonDays);
    return forecast.kind === "forecast" ? (forecast.collections[0]?.highDays ?? null) : null;
  };

  const fastest = finishAt(MAX_STEPS);
  if (fastest === null || fastest > days) return { kind: "tooSoon", earliestDays: fastest };

  let best = { steps: MAX_STEPS, finishDays: fastest };
  let low = 1;
  while (low < best.steps) {
    const steps = Math.floor((low + best.steps) / 2);
    const finishDays = finishAt(steps, days);
    if (finishDays !== null) best = { steps, finishDays };
    else low = steps + 1;
  }
  return { kind: "pace", budget: budgetFor(best.steps), finishDays: best.finishDays };
}

function budgetFor(steps: number): ForecastBudget {
  return {
    read: PACE_STEP.read * steps,
    review: PACE_STEP.review * steps,
    quiz: PACE_STEP.quiz * steps,
  };
}
