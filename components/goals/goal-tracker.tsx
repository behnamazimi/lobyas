"use client";

import { useMountEffect } from "@/hooks/use-mount-effect";
import { saveInBackground } from "@/lib/background-save";
import type { GoalDay } from "@/lib/goals/settings";
import { fetchGoalDay } from "./fetch-goal-day";
import { GoalCelebrationDialog } from "./goal-celebration-dialog";
import { resetGoals, seedGoals, setLiveGoals } from "./goal-store";

/** A collection working towards a date gets its goals for the day on the first load. */
async function updatePace(collectionId: string) {
  if (await saveInBackground("/api/goals/pace", { collectionId })) return;
  const fresh = await fetchGoalDay(collectionId);
  if (fresh) setLiveGoals({ collectionId, name: fresh.name, day: fresh.day });
}

export function GoalTracker({
  streak,
  ...seed
}: {
  collection: { id: string; name: string; day: GoalDay } | null;
  celebrate: boolean;
  timeZone: string;
  streak: number;
}) {
  useMountEffect(() => {
    seedGoals(seed);
    if (seed.collection?.day.paceDue) void updatePace(seed.collection.id);
    return resetGoals;
  });
  return <GoalCelebrationDialog streak={streak} />;
}
