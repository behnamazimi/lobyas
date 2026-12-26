import { describe, expect, it } from "vitest";
import { DEFAULT_FORECAST_RATES, forecastMastery } from "./forecast";
import { paceForDate } from "./pace-for-date";
import type { TraceCandidate } from "./types";

const NOW = new Date("2026-10-11T08:00:00Z");

function terms(size: number, extra: Partial<TraceCandidate> = {}): TraceCandidate[] {
  return Array.from({ length: size }, (_, index) => ({
    termId: `t-${index}`,
    collectionId: "c",
    createdAt: new Date(NOW.getTime() - (1000 - index) * 60_000),
    readCount: 0,
    lastReadAt: null,
    recallStability: null,
    recallDifficulty: null,
    reviewRecallCount: 0,
    lastReviewRecallAt: null,
    quizKnowledgePosterior: null,
    quizTestCount: 0,
    lastQuizTestedAt: null,
    everMasteredAt: null,
    everLearningAt: null,
    markedKnownAt: null,
    ...extra,
  }));
}

function plan(candidates: TraceCandidate[], days: number) {
  return paceForDate(candidates, days, DEFAULT_FORECAST_RATES, NOW);
}

describe("paceForDate", () => {
  const collection = terms(150);

  it("offers the earliest realistic day when the date is too close, and can keep it", () => {
    const tooSoon = plan(collection, 2);
    if (tooSoon.kind !== "tooSoon" || tooSoon.earliestDays === null) {
      throw new Error(`expected an earliest day, got ${JSON.stringify(tooSoon)}`);
    }
    expect(plan(collection, tooSoon.earliestDays).kind).toBe("pace");
    expect(plan(collection, tooSoon.earliestDays - 1).kind).toBe("tooSoon");
  });

  it("picks the lightest pace that makes the date", () => {
    const relaxed = plan(collection, 300);
    const tight = plan(collection, 90);
    if (relaxed.kind !== "pace" || tight.kind !== "pace") throw new Error("expected paces");
    expect(tight.finishDays).toBeLessThanOrEqual(90);
    expect(tight.budget.review).toBeGreaterThan(relaxed.budget.review);

    const step = { read: 10, review: 10, quiz: 5 };
    const lighter = forecastMastery(
      collection,
      {
        read: tight.budget.read - step.read,
        review: tight.budget.review - step.review,
        quiz: tight.budget.quiz - step.quiz,
      },
      DEFAULT_FORECAST_RATES,
      NOW,
    );
    if (lighter.kind !== "forecast") throw new Error("expected a forecast");
    expect(lighter.collections[0]!.highDays ?? Infinity).toBeGreaterThan(90);
  });

  it("has nothing to plan once every term is mastered or marked known", () => {
    expect(
      plan([...terms(3, { everMasteredAt: NOW }), ...terms(2, { markedKnownAt: NOW })], 30),
    ).toEqual({ kind: "done" });
  });
});
