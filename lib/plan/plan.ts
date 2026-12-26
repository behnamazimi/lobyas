import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/** `endsAt` is null on Free, and on Pro with no end. */
export type Plan = { isPro: boolean; endsAt: string | null };

/** The signed-in person's plan. Pass the user-scoped client. */
export async function getMyPlan(client: SupabaseClient<Database>): Promise<Plan> {
  const { data, error } = await client.rpc("my_plan");
  if (error) throw error;

  const row = data?.[0];
  if (!row) throw new Error("Couldn't read the plan.");
  return { isPro: row.is_pro, endsAt: row.ends_at };
}

export function planName(plan: Pick<Plan, "isPro">): string {
  return plan.isPro ? "Pro" : "Free plan";
}
