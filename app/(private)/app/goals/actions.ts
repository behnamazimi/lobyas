"use server";

import { revalidatePath } from "next/cache";
import { requireAuthenticatedClient } from "@/lib/auth/require-session";
import { parseCurrentCollectionId } from "@/lib/collections/current";
import { loadGoalCollection } from "@/lib/goals/current";
import { loadGoalForecast, type GoalForecast } from "@/lib/goals/forecast";
import { isPlannableDate, planForDate, type GoalDatePlan } from "@/lib/goals/date-plan";
import { GOAL_TIERS, parseDailyGoals, type DailyGoals, type GoalTier } from "@/lib/goals/levels";
import {
  applyRemindersChange,
  MAX_REMINDERS,
  parseRemindersChange,
  type Reminder,
} from "@/lib/reminders/reminders";
import {
  claimGoalCelebration,
  getRequestGoalSettings,
  loadGoalDay,
  loadReminders,
  saveCollectionGoals,
  saveGoalCelebrate,
  saveGoalDate,
  saveReminders,
  type GoalDay,
} from "@/lib/goals/settings";
import { getMyPlan } from "@/lib/plan/plan";

export async function getGoalsPageData() {
  const auth = await requireAuthenticatedClient();
  if ("error" in auth) return { error: "Log in to set your daily goals." as const };

  const [collection, settings] = await Promise.all([
    loadGoalCollection(auth.supabase, auth.user.id),
    getRequestGoalSettings(auth.user.id),
  ]);
  if (!collection) return { collection: null, settings };

  const [day, isPro] = await Promise.all([
    loadGoalDay(auth.supabase, collection.id),
    getMyPlan(auth.supabase)
      .then((plan) => plan.isPro)
      .catch((error: unknown) => {
        // Goals work without a plan; only the date card is left out.
        console.error("Couldn't read the plan for the Goals page:", error);
        return false;
      }),
  ]);
  return { collection, settings, day, isPro };
}

/** Works out what a date takes, and with `save` starts on it. The server always works
 *  the goals out itself, so what is saved is what the date needs now. */
export async function planGoalDateAction(input: {
  collectionId: string;
  date: string;
  save: boolean;
}): Promise<{ error?: string; plan?: GoalDatePlan; day?: GoalDay }> {
  const collectionId = parseCurrentCollectionId(input.collectionId);
  if (!collectionId) return { error: "That collection doesn't look right." };
  const auth = await requireAuthenticatedClient();
  if ("error" in auth) return { error: auth.error };

  try {
    const [plan, day] = await Promise.all([
      getMyPlan(auth.supabase),
      loadGoalDay(auth.supabase, collectionId),
    ]);
    if (!plan.isPro) return { error: "Picking a date is part of Pro." };
    if (!day.date || !isPlannableDate(input.date, day.date)) {
      return { error: "Pick a day after today, within a year." };
    }

    const datePlan = await planForDate(auth.supabase, auth.user.id, collectionId, {
      date: input.date,
      today: day.date,
    });
    if (input.save !== true || datePlan.kind !== "pace") return { plan: datePlan };

    await saveGoalDate(auth.supabase, {
      collectionId,
      date: input.date,
      goals: datePlan.goals,
    });
    revalidatePath("/app/goals");
    return { plan: datePlan, day: await loadGoalDay(auth.supabase, collectionId) };
  } catch (error) {
    console.error("Planning a goal date failed:", error);
    return { error: "Couldn't work out a pace. Try again." };
  }
}

/** Drops the date and keeps the goals as they are. */
export async function removeGoalDateAction(collectionId: string): Promise<{ error?: string }> {
  if (!parseCurrentCollectionId(collectionId)) {
    return { error: "That collection doesn't look right." };
  }
  const auth = await requireAuthenticatedClient();
  if ("error" in auth) return { error: auth.error };

  try {
    await saveGoalDate(auth.supabase, { collectionId, date: null, goals: null });
  } catch {
    return { error: "Couldn't remove the date. Try again." };
  }
  revalidatePath("/app/goals");
  return {};
}

export async function forecastGoalsAction(
  collectionId: string,
  goals: DailyGoals,
): Promise<{ forecast?: GoalForecast; error?: string }> {
  const parsed = parseDailyGoals(goals);
  if (!parsed || !parseCurrentCollectionId(collectionId)) {
    return { error: "Those goals don't look right." };
  }
  const auth = await requireAuthenticatedClient();
  if ("error" in auth) return { error: auth.error };

  try {
    return {
      forecast: await loadGoalForecast(auth.supabase, auth.user.id, collectionId, parsed),
    };
  } catch {
    return { error: "Couldn't work out a forecast. Try again." };
  }
}

export async function saveGoalsAction(input: {
  collectionId: string;
  goals: DailyGoals;
  applyToAll: boolean;
  tiers: GoalTier[];
}): Promise<{ error?: string; day?: GoalDay }> {
  const goals = parseDailyGoals(input.goals);
  const tiers = Array.isArray(input.tiers)
    ? input.tiers.filter((tier) => GOAL_TIERS.includes(tier))
    : [];
  if (!goals || !parseCurrentCollectionId(input.collectionId)) {
    return { error: "Those goals don't look right." };
  }
  const auth = await requireAuthenticatedClient();
  if ("error" in auth) return { error: auth.error };

  try {
    await saveCollectionGoals(auth.supabase, {
      collectionId: input.collectionId,
      goals,
      applyToAll: input.applyToAll === true,
      tiers,
    });
  } catch {
    return { error: "Couldn't save your goals. Try again." };
  }
  revalidatePath("/app/goals");
  // The goals are saved by now; without a fresh day the page keeps its own.
  const day = await loadGoalDay(auth.supabase, input.collectionId).catch(() => undefined);
  return { day };
}

export async function setGoalCelebrateAction(celebrate: boolean): Promise<{ error?: string }> {
  const auth = await requireAuthenticatedClient();
  if ("error" in auth) return { error: auth.error };

  try {
    await saveGoalCelebrate(auth.supabase, auth.user.id, celebrate);
    return {};
  } catch {
    return { error: "Couldn't save that. Try again." };
  }
}

export async function claimGoalCelebrationAction(
  collectionId: string,
  tier: GoalTier,
  caughtUp: boolean,
): Promise<{ claimed: boolean; day?: GoalDay }> {
  if (!GOAL_TIERS.includes(tier) || !parseCurrentCollectionId(collectionId)) {
    return { claimed: false };
  }
  const auth = await requireAuthenticatedClient();
  if ("error" in auth) return { claimed: false };

  try {
    const claimed = await claimGoalCelebration(auth.supabase, collectionId, tier, caughtUp);
    return { claimed, day: await loadGoalDay(auth.supabase, collectionId) };
  } catch {
    return { claimed: false };
  }
}

/** One change to the stored reminders; the reply is the whole list as saved, so
 *  the card also picks up what other devices changed. */
export async function saveRemindersAction(
  input: unknown,
): Promise<{ error?: string; reminders?: Reminder[] }> {
  const change = parseRemindersChange(input);
  if (!change) return { error: "That reminder doesn't look right." };
  const auth = await requireAuthenticatedClient();
  if ("error" in auth) return { error: auth.error };

  try {
    const next = applyRemindersChange(await loadReminders(auth.supabase, auth.user.id), change);
    if (!next) return { error: `You can have up to ${MAX_REMINDERS} reminders.` };
    await saveReminders(auth.supabase, auth.user.id, next);
    revalidatePath("/app/goals");
    return { reminders: next };
  } catch {
    return { error: "Couldn't save your reminders. Try again." };
  }
}
