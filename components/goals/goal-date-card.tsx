"use client";

import { useId, useState, useTransition } from "react";
import { planGoalDateAction, removeGoalDateAction } from "@/app/(private)/app/goals/actions";
import { Banner, FormField, Pill, SectionCard, TextInput } from "@/components/kit";
import type { GoalDatePlan } from "@/lib/goals/date-plan";
import { MAX_GOAL_DATE_DAYS, type DailyGoals } from "@/lib/goals/levels";
import type { GoalDay } from "@/lib/goals/settings";
import { addDaysToKey } from "@/lib/trace/local-day";

const FAILED = "Something went wrong. Try again.";

const dateFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "long",
  day: "numeric",
  year: "numeric",
});

function formatDay(key: string): string {
  return dateFormat.format(new Date(key));
}

function describeGoals({ read, review, quiz }: DailyGoals): string {
  return `${read} to read, ${review} to recall and ${quiz} to test`;
}

/** Pro: pick the day a collection should be mastered by, and the goals follow. */
export function GoalDateCard({
  collectionId,
  today,
  targetDate,
  isBehind,
  onChange,
}: {
  collectionId: string;
  /** The member's local day, "YYYY-MM-DD". */
  today: string;
  targetDate: string | null;
  /** The current goals no longer make the date. */
  isBehind: boolean;
  /** The day as saved, or null when the date was removed. */
  onChange: (day: GoalDay | null) => void;
}) {
  const inputId = useId();
  const [isEditing, setIsEditing] = useState(false);
  const [date, setDate] = useState("");
  const [plan, setPlan] = useState<GoalDatePlan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function pick(next: string) {
    setDate(next);
    setPlan(null);
    setError(null);
  }

  function submit(day: string, save: boolean) {
    pick(day);
    startTransition(async () => {
      const result = await planGoalDateAction({ collectionId, date: day, save }).catch(() => ({
        error: FAILED,
        plan: undefined,
        day: undefined,
      }));
      setError(result.error ?? null);
      setPlan(result.plan ?? null);
      if (result.day) {
        pick("");
        setIsEditing(false);
        onChange(result.day);
      }
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await removeGoalDateAction(collectionId).catch(() => ({ error: FAILED }));
      setError(result.error ?? null);
      if (!result.error) onChange(null);
    });
  }

  return (
    <SectionCard
      title="Be ready by a date"
      description={
        targetDate
          ? `Ready by about ${formatDay(targetDate)}. Your goals below are updated once a day to get you there.`
          : "Pick a day, like an exam or a trip, and get the daily goals that take you there."
      }
    >
      {targetDate && !isEditing ? (
        <div className="flex flex-col gap-3">
          {isBehind ? (
            <Banner>These goals won&apos;t make that date any more. Pick a later one.</Banner>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Pill variant="soft" disabled={isPending} onClick={() => setIsEditing(true)}>
              Change date
            </Pill>
            <Pill variant="ghost" disabled={isPending} onClick={remove}>
              Remove date
            </Pill>
          </div>
        </div>
      ) : (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            submit(date, false);
          }}
        >
          <FormField label="Ready by" htmlFor={inputId} className="min-w-40 flex-1">
            <TextInput
              id={inputId}
              type="date"
              required
              min={addDaysToKey(today, 1)}
              max={addDaysToKey(today, MAX_GOAL_DATE_DAYS)}
              value={date}
              onChange={(event) => pick(event.target.value)}
            />
          </FormField>
          <Pill type="submit" variant="soft" className="h-12" disabled={!date || isPending}>
            {isPending ? "Working it out…" : "See the pace"}
          </Pill>
          {isEditing ? (
            <Pill
              variant="ghost"
              className="h-12"
              disabled={isPending}
              onClick={() => {
                pick("");
                setIsEditing(false);
              }}
            >
              Cancel
            </Pill>
          ) : null}
        </form>
      )}
      <div aria-live="polite">
        {plan ? <PlanResult plan={plan} isPending={isPending} date={date} onPick={submit} /> : null}
        {error ? <p className="m-0 mt-3 text-sm text-wrong-text">{error}</p> : null}
      </div>
    </SectionCard>
  );
}

function PlanResult({
  plan,
  date,
  isPending,
  onPick,
}: {
  plan: GoalDatePlan;
  date: string;
  isPending: boolean;
  onPick: (date: string, save: boolean) => void;
}) {
  if (plan.kind === "done") {
    return <p className="m-0 mt-3 text-sm font-semibold">Every term here is mastered already.</p>;
  }

  if (plan.kind === "tooSoon") {
    const { earliest } = plan;
    return (
      <div className="mt-3 flex flex-col items-start gap-3">
        <p className="m-0 text-sm font-semibold">
          {earliest
            ? `That's too soon for this collection. At a pace you can keep, about ${formatDay(earliest)} is realistic.`
            : "This collection takes over a year, even at a high pace. Try it with a smaller one."}
        </p>
        {earliest ? (
          <Pill variant="soft" disabled={isPending} onClick={() => onPick(earliest, false)}>
            Try {formatDay(earliest)}
          </Pill>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mt-3 flex flex-col items-start gap-3">
      <p className="m-0 text-sm font-semibold">
        Each day: {describeGoals(plan.goals)}. If you keep it up, you&apos;d be done by about{" "}
        {formatDay(plan.finishOn)}.
      </p>
      <Pill disabled={isPending} onClick={() => onPick(date, true)}>
        Use this pace
      </Pill>
    </div>
  );
}
