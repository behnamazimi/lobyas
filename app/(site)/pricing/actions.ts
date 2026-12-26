"use server";

import { requireAuthenticatedClient } from "@/lib/auth/require-session";

/** Remembers that the member wants one email when Pro goes on sale. */
export async function askAboutProAction(): Promise<{ error?: string }> {
  const auth = await requireAuthenticatedClient();
  if ("error" in auth) return { error: auth.error };

  const now = new Date().toISOString();
  const { error } = await auth.supabase
    .from("user_settings")
    .upsert(
      { user_id: auth.user.id, pro_interest_at: now, updated_at: now },
      { onConflict: "user_id" },
    );
  return error ? { error: "Couldn't save that. Try again." } : {};
}
