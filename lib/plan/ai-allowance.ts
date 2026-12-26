import { storyCost } from "@/lib/ai-credits/costs";
import type { CreditCosts } from "@/lib/ai-credits/types";
import { termsForLength } from "@/lib/stories/length";
import { pluralize } from "@/lib/utils";

/** Counts this big are rounded down to a ten: "about 124" reads as exact. */
const ROUND_FROM = 100;

function roughly(count: number): number {
  return count >= ROUND_FROM ? Math.floor(count / 10) * 10 : count;
}

function storiesFor(credits: number, costs: CreditCosts): number {
  return Math.floor(credits / storyCost(termsForLength("short"), costs));
}

function questionsFor(credits: number, { quiz }: CreditCosts): number {
  const affordable = ((credits - quiz.baseCredits) * quiz.unitSize) / quiz.creditsPerUnit;
  return Math.max(0, Math.floor(Number(affordable.toFixed(6))));
}

/** Credits in words people can use, like "about 4 short stories or 20 quiz
 *  questions". Members never see credits themselves. Null when nothing fits. */
export function describeAllowance(credits: number, costs: CreditCosts): string | null {
  const stories = roughly(storiesFor(credits, costs));
  const questions = roughly(questionsFor(credits, costs));
  const parts = [
    stories > 0 && pluralize(stories, "short story", "short stories"),
    questions > 0 && pluralize(questions, "quiz question"),
  ].filter(Boolean);
  return parts.length > 0 ? `about ${parts.join(" or ")}` : null;
}

/** The running-low hints. Null when not even one more fits. */
export function moreStoriesHint(credits: number, costs: CreditCosts): string | null {
  const count = storiesFor(credits, costs);
  if (count === 0) return null;
  return `Enough for about ${pluralize(count, "more short story", "more short stories")}.`;
}

export function moreQuestionsHint(credits: number, costs: CreditCosts): string | null {
  const count = questionsFor(credits, costs);
  if (count === 0) return null;
  return `Enough for about ${pluralize(count, "more quiz question")}.`;
}
