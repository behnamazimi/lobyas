import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { addDaysToKey, daysBetweenKeys } from "@/lib/trace/local-day";
import { loadPaceForDate } from "./forecast";
import { MAX_GOAL_DATE_DAYS, type DailyGoals } from "./levels";
import { saveGoalDate, type GoalDay } from "./settings";

type Client = SupabaseClient<Database>;

/** What it takes to have a collection mastered by a date. Days are "YYYY-MM-DD". */
export type GoalDatePlan =
  | { kind: "done" }
  | { kind: "pace"; goals: DailyGoals; finishOn: string }
  /** Null when even the top pace takes over a year. */
  | { kind: "tooSoon"; earliest: string | null };

/** Whether `date` is a real day after `today` and within reach of the forecast. */
export function isPlannableDate(date: unknown, today: string): date is string {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const days = daysBetweenKeys(today, date);
  // A day that doesn't exist, like 30 February, rolls over to another one.
  return days >= 1 && days <= MAX_GOAL_DATE_DAYS && addDaysToKey(today, days) === date;
}

export async function planForDate(
  client: Client,
  userId: string,
  collectionId: string,
  { date, today }: { date: string; today: string },
): Promise<GoalDatePlan> {
  const pace = await loadPaceForDate(client, userId, collectionId, daysBetweenKeys(today, date));
  switch (pace.kind) {
    case "done":
      return pace;
    case "pace":
      return {
        kind: "pace",
        goals: pace.budget,
        finishOn: addDaysToKey(today, pace.finishDays),
      };
    case "tooSoon":
      return {
        kind: "tooSoon",
        earliest: pace.earliestDays === null ? null : addDaysToKey(today, pace.earliestDays),
      };
  }
}

/** The day's update of a collection working towards a date. When the date can't be
 *  made any more the goals stay, and the Goals page offers a later one. */
export async function updatePaceForToday(
  client: Client,
  userId: string,
  collectionId: string,
  day: GoalDay,
): Promise<void> {
  if (!day.paceDue || !day.targetDate || !day.date) return;
  const plan = await planForDate(client, userId, collectionId, {
    date: day.targetDate,
    today: day.date,
  });
  await saveGoalDate(client, {
    collectionId,
    date: day.targetDate,
    goals: plan.kind === "pace" ? plan.goals : null,
    expectedDate: day.targetDate,
  });
}
