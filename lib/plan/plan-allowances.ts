import type { SupabaseClient } from "@supabase/supabase-js";
import { getAiCreditSettingsForAdmin } from "@/lib/ai-credits/admin";
import { getCreditCosts } from "@/lib/ai-credits/repository";
import type { Database } from "@/lib/supabase/database.types";
import { describeAllowance } from "./ai-allowance";

/** What each plan's monthly AI is enough for, in words. */
export type PlanAllowances = { free: string | null; pro: string | null };

/** Read from the same settings that grant the AI, so the plans page can't
 *  promise something else. Needs the server's own client: members can't read
 *  the grant settings. */
export async function getPlanAllowances(
  service: SupabaseClient<Database>,
): Promise<PlanAllowances> {
  const [settings, costs] = await Promise.all([
    getAiCreditSettingsForAdmin(service),
    getCreditCosts(service),
  ]);
  if (!settings.enabled) return { free: null, pro: null };

  return {
    free: describeAllowance(settings.monthlyRefill, costs),
    pro: describeAllowance(settings.monthlyRefill + settings.proMonthly, costs),
  };
}
