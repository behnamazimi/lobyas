import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { testCosts } from "@/lib/ai-credits/test-costs";
import type { Database } from "@/lib/supabase/database.types";

const settings = vi.hoisted(() => ({ enabled: true, monthlyRefill: 20, proMonthly: 600 }));
vi.mock("@/lib/ai-credits/admin", () => ({ getAiCreditSettingsForAdmin: async () => settings }));
vi.mock("@/lib/ai-credits/repository", () => ({ getCreditCosts: async () => testCosts }));
const { getPlanAllowances } = await import("./plan-allowances");

const client = {} as SupabaseClient<Database>;

beforeEach(() => {
  settings.enabled = true;
});

describe("getPlanAllowances", () => {
  it("adds Pro's amount to the free one", async () => {
    expect(await getPlanAllowances(client)).toEqual({
      free: "about 4 short stories or 20 quiz questions",
      pro: "about 120 short stories or 620 quiz questions",
    });
  });

  it("promises no amounts while AI credits are switched off", async () => {
    settings.enabled = false;
    expect(await getPlanAllowances(client)).toEqual({ free: null, pro: null });
  });
});
