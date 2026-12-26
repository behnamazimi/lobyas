"use client";

import Link from "next/link";
import { TopUpButton } from "@/components/ai-credits/top-up-button";
import { SettingsPanel, SettingsRow, SettingsStack } from "@/components/settings/ui";
import { formatRenewalDay, formatUtcDate } from "@/lib/ai-credits/explainer";
import { freeExtraLine } from "@/lib/ai-credits/topup-copy";
import type { TopUpState } from "@/lib/ai-credits/types";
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

function describeAiLeft(ai: AiAccessView): string {
  const left = ai.kind === "credits" ? describeAllowance(ai.remaining, ai.costs) : null;
  const status = left ? `Enough for ${left}. Making a story's audio counts too.` : ALL_USED;
  return `${status} Renews ${formatRenewalDay(new Date())}.`;
}

function AiRows({ ai }: { ai: AiAccessView }) {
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
      <FreeExtraRow topUp={ai.topUp} />
    </>
  );
}

type PlanPanelProps = {
  /** Null when it couldn't be read. */
  plan: Plan | null;
  ai: AiAccessView;
};

export function PlanPanel({ plan, ai }: PlanPanelProps) {
  return (
    <SettingsPanel id="ai" title="Your plan" description="What you have, and how much AI is left.">
      <SettingsStack>
        {plan ? <PlanRow plan={plan} /> : null}
        <AiRows ai={ai} />
      </SettingsStack>
      <p className="m-0 text-xs leading-snug font-semibold text-muted">
        When you use AI, the terms, definitions and any outline you write are sent to our AI
        provider.
      </p>
    </SettingsPanel>
  );
}
