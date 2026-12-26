import { MeMenu, type PlanSummary } from "@/components/me/me-menu";
import { getMyCreditState } from "@/lib/ai-credits/repository";
import { getSessionUser } from "@/lib/auth/require-session";
import { planMenuMode } from "@/lib/llm/central";
import { describeAllowance } from "@/lib/plan/ai-allowance";
import { getMyPlan } from "@/lib/plan/plan";

export default async function MePage() {
  return <MeMenu plan={await loadPlanSummary()} />;
}

/** Null hides the plan strip: AI is off, or the lookup failed. */
async function loadPlanSummary(): Promise<PlanSummary | null> {
  if (planMenuMode() === "hidden") return null;
  const { supabase } = await getSessionUser();
  try {
    const [plan, credits] = await Promise.all([getMyPlan(supabase), getMyCreditState(supabase)]);
    if (!credits?.enabled) return null;
    return { isPro: plan.isPro, aiLeft: describeAllowance(credits.remaining, credits.costs) };
  } catch (err) {
    console.error("Couldn't load the plan:", err);
    return null;
  }
}
