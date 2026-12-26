"use client";

import Link from "next/link";
import { TopUpButton } from "@/components/ai-credits/top-up-button";
import { SettingsPanel, SettingsRow, SettingsStack } from "@/components/settings/ui";
import { formatUtcDate, refillLines } from "@/lib/ai-credits/explainer";
import { freeExtraLine } from "@/lib/ai-credits/topup-copy";
import type { CreditSchedule, TopUpState } from "@/lib/ai-credits/types";
import type { AiAccessView } from "@/lib/llm/types";
import { describeAllowance } from "@/lib/plan/ai-allowance";
import { planName, type Plan } from "@/lib/plan/plan";
import { PRICING_PATH } from "@/lib/site";

const ALL_USED = "You've used your AI for now.";

function describePlan(plan: Plan): string {
  if (!plan.isPro) return "Studying is free, with some AI every month.";
  const end = plan.endsAt ? ` until ${formatUtcDate(new Date(plan.endsAt))}` : "";
  return `Much more AI every month${end}.`;
}

function PlanRow({ plan }: { plan: Plan }) {
  return (
    <SettingsRow title={planName(plan)} description={describePlan(plan)}>
      <Link href={PRICING_PATH} className="link text-sm font-bold">
        Compare plans
      </Link>
    </SettingsRow>
  );
}

function FreeExtraRow({ topUp }: { topUp: TopUpState | undefined }) {
  const copy = freeExtraLine(topUp);
  if (!copy) return null;

  return (
    <SettingsRow title="Need more?" description={copy}>
      {topUp?.available ? <TopUpButton variant="soft" /> : null}
    </SettingsRow>
  );
}

/** When more AI arrives and what runs out. Hidden when there is nothing to say. */
function RenewalRow({ schedule }: { schedule: CreditSchedule | null }) {
  const lines = refillLines(schedule);
  if (lines.length === 0) return null;

  return (
    <SettingsRow
      title="Renewal"
      description={
        <ul className="m-0 list-none space-y-1 p-0">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      }
    >
      {null}
    </SettingsRow>
  );
}

function describeAiLeft(ai: AiAccessView): string {
  const left = ai.kind === "credits" ? describeAllowance(ai.remaining, ai.costs) : null;
  return left ? `Enough for ${left}. Making a story's audio counts too.` : ALL_USED;
}

function AiRows({ ai, schedule }: { ai: AiAccessView; schedule: CreditSchedule | null }) {
  if (ai.kind === "unavailable" && ai.reason === "none") {
    return (
      <SettingsRow title="AI" description="AI isn't available right now.">
        {null}
      </SettingsRow>
    );
  }

  return (
    <>
      <SettingsRow title="AI left" description={describeAiLeft(ai)}>
        {null}
      </SettingsRow>
      <RenewalRow schedule={schedule} />
      <FreeExtraRow topUp={ai.topUp} />
    </>
  );
}

type PlanPanelProps = {
  /** Null when it couldn't be read. */
  plan: Plan | null;
  ai: AiAccessView;
  schedule: CreditSchedule | null;
};

export function PlanPanel({ plan, ai, schedule }: PlanPanelProps) {
  return (
    <SettingsPanel id="ai" title="Your plan" description="What you have, and how much AI is left.">
      <SettingsStack>
        {plan ? <PlanRow plan={plan} /> : null}
        <AiRows ai={ai} schedule={schedule} />
      </SettingsStack>
      <p className="m-0 text-xs leading-snug font-semibold text-muted">
        When you use AI, the terms, definitions and any outline you write are sent to our AI
        provider.
      </p>
    </SettingsPanel>
  );
}
