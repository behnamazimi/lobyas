"use server";

import { AdminError } from "@/lib/admin/admin-error";
import { runAdminAction } from "@/lib/admin/action";
import {
  creditSettingsSchema,
  grantCreditsSchema,
  type CreditSettingsInput,
} from "@/lib/ai-credits/settings-schema";
import { PRICING_PATH } from "@/lib/site";

const REVALIDATE = {
  revalidate: ["/admin", "/admin/ai", "/admin/ai/credits", "/admin/people", "/admin/people/[id]"],
};

/** The public plans page says how much AI each plan includes. */
const REVALIDATE_WITH_PLANS_PAGE = { revalidate: [...REVALIDATE.revalidate, PRICING_PATH] };

export async function saveAiCreditSettings(input: CreditSettingsInput) {
  return runAdminAction(async ({ supabase }) => {
    const parsed = creditSettingsSchema.safeParse(input);
    if (!parsed.success) throw new AdminError("Check the numbers and try again.");

    const { error } = await supabase.rpc("admin_set_ai_credit_settings", {
      p_free: parsed.data.freeMonthly,
      p_pro: parsed.data.proMonthly,
      p_topup: parsed.data.selfTopupAmount,
      p_quiz_per_question: parsed.data.quizCreditsPerQuestion,
      p_story_base: parsed.data.storyBaseCredits,
      p_story_per_term: parsed.data.storyCreditsPerTerm,
      p_narration_per_thousand: parsed.data.narrationCreditsPerThousand,
    });
    if (error) throw error;
  }, REVALIDATE_WITH_PLANS_PAGE);
}

export async function grantAiCredits(input: {
  userId: string;
  amount: number;
  note?: string;
  expiresOn?: string;
}) {
  return runAdminAction(async ({ supabase }) => {
    const parsed = grantCreditsSchema.safeParse(input);
    if (!parsed.success) {
      throw new AdminError(parsed.error.issues[0]?.message ?? "Check the details.");
    }

    const { error } = await supabase.rpc("admin_grant_ai_credits", {
      p_user_id: parsed.data.userId,
      p_amount: parsed.data.amount,
      p_note: parsed.data.note ?? "",
      ...(parsed.data.expiresOn ? { p_expires_at: `${parsed.data.expiresOn}T23:59:59Z` } : {}),
    });
    if (error) throw error;
  }, REVALIDATE);
}

export async function resetAiCredits(userId: string) {
  return runAdminAction(async ({ supabase }) => {
    const { error } = await supabase.rpc("admin_reset_ai_credits", {
      p_user_id: userId,
      p_note: "",
    });
    if (error) throw error;
  }, REVALIDATE);
}
