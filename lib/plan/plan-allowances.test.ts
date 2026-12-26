import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { testCosts } from "@/lib/ai-credits/test-costs";
import type { Database } from "@/lib/supabase/database.types";

const settings = vi.hoisted(() => ({ freeMonthly: 40, proMonthly: 640 }));
vi.mock("@/lib/ai-credits/admin", () => ({ getAiCreditSettingsForAdmin: async () => settings }));
vi.mock("@/lib/ai-credits/repository", () => ({ getCreditCosts: async () => testCosts }));
const { getPlanAllowances } = await import("./plan-allowances");

const client = {} as SupabaseClient<Database>;

describe("getPlanAllowances", () => {
  it("describes each plan's whole amount", async () => {
    expect(await getPlanAllowances(client)).toEqual({
      free: "about 8 short stories or 40 quiz questions",
      pro: "about 120 short stories or 640 quiz questions",
    });
  });
});
