"use server";

import { revalidatePath } from "next/cache";
import { requireAuthenticatedClient } from "@/lib/auth/require-session";
import { getMyPlan, type Plan } from "@/lib/plan/plan";

/** The signed-in person's plan, for the account menus. Null when the lookup
 *  fails, so the menus just hide the row. */
export async function getMyPlanAction(): Promise<Plan | null> {
  const auth = await requireAuthenticatedClient();
  if ("error" in auth) return null;

  try {
    return await getMyPlan(auth.supabase);
  } catch (err) {
    console.error("Couldn't load the plan:", err);
    return null;
  }
}

export type TopUpResult =
  | { ok: true }
  | { ok: false; reason: "unavailable" | "not-needed" | "already-today" | "failed" };

/** Adds the free top-up to the signed-in user's credits. It ends when
 *  Pro goes on sale. */
export async function topUpAiCreditsAction(): Promise<TopUpResult> {
  const auth = await requireAuthenticatedClient();
  if ("error" in auth) return { ok: false, reason: "failed" };

  const { error } = await auth.supabase.rpc("my_self_topup_ai_credits");
  if (error) {
    if (error.message.includes("topup_unavailable")) return { ok: false, reason: "unavailable" };
    if (error.message.includes("topup_not_needed")) return { ok: false, reason: "not-needed" };
    if (error.message.includes("topup_already_today")) {
      return { ok: false, reason: "already-today" };
    }
    console.error("Couldn't top up AI credits:", error);
    return { ok: false, reason: "failed" };
  }

  revalidatePath("/app/settings");
  revalidatePath("/app/me");
  revalidatePath("/app/quiz");
  revalidatePath("/app/read/stories");
  return { ok: true };
}
