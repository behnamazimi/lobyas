import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  admin: true,
  rpcError: null as Error | null,
  rpcCalls: [] as { name: string; args: unknown }[],
  revalidated: [] as string[],
}));

vi.mock("next/cache", () => ({ revalidatePath: (path: string) => state.revalidated.push(path) }));
vi.mock("@/lib/auth/require-session", async () => {
  const { AdminError } = await import("@/lib/admin/admin-error");
  return {
    requireAdminClient: async () => {
      if (!state.admin) throw new AdminError("Admins only.");
      return {
        supabase: {
          rpc: (name: string, args: unknown) => {
            state.rpcCalls.push({ name, args });
            return Promise.resolve({ error: state.rpcError });
          },
        },
      };
    },
  };
});

const { grantAiCredits, resetAiCredits, saveAiCreditSettings } = await import("./actions");

beforeEach(() => {
  state.admin = true;
  state.rpcError = null;
  state.rpcCalls = [];
  state.revalidated = [];
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("grantAiCredits", () => {
  it("passes an expiry as the end of that day, UTC", async () => {
    await grantAiCredits({ userId: "u1", amount: 5, expiresOn: "2027-01-31" });
    expect(state.rpcCalls[0]?.args).toMatchObject({
      p_expires_at: "2027-01-31T23:59:59Z",
    });
    state.rpcCalls = [];
    await grantAiCredits({ userId: "u1", amount: 5, expiresOn: "" });
    expect(state.rpcCalls[0]?.args).not.toHaveProperty("p_expires_at");
    expect(await grantAiCredits({ userId: "u1", amount: 5, expiresOn: "soon" })).toEqual({
      ok: false,
      error: "Pick a date.",
    });
  });

  it("grants to the person and refreshes the admin pages", async () => {
    const result = await grantAiCredits({
      userId: "u1",
      amount: 25,
      note: "beta",
    });

    expect(result).toEqual({ ok: true, data: undefined });
    expect(state.rpcCalls).toEqual([
      {
        name: "admin_grant_ai_credits",
        args: { p_user_id: "u1", p_amount: 25, p_note: "beta" },
      },
    ]);
    expect(state.revalidated).toEqual([
      "/admin",
      "/admin/ai",
      "/admin/ai/credits",
      "/admin/people",
      "/admin/people/[id]",
    ]);
  });

  it("returns readable messages for expected mistakes, without granting", async () => {
    expect(await grantAiCredits({ userId: "u1", amount: 0 })).toEqual({
      ok: false,
      error: "Enter at least 1 credit.",
    });
    expect(state.rpcCalls).toEqual([]);
    expect(state.revalidated).toEqual([]);
  });

  it("hides database errors behind a generic message", async () => {
    state.rpcError = new Error("permission denied for table x");
    expect(await grantAiCredits({ userId: "u1", amount: 5 })).toEqual({
      ok: false,
      error: "Something went wrong. Try again.",
    });
  });
});

describe("the other admin actions", () => {
  it("save valid settings and refuse invalid ones", async () => {
    const valid = {
      freeMonthly: 40,
      proMonthly: 640,
      quizCreditsPerQuestion: 1,
      storyBaseCredits: 2,
      storyCreditsPerTerm: 0.5,
      narrationCreditsPerThousand: 7.5,
      selfTopupAmount: 30,
    };
    expect(await saveAiCreditSettings(valid)).toMatchObject({ ok: true });
    expect(state.rpcCalls).toEqual([
      {
        name: "admin_set_ai_credit_settings",
        args: {
          p_free: 40,
          p_pro: 640,
          p_topup: 30,
          p_quiz_per_question: 1,
          p_story_base: 2,
          p_story_per_term: 0.5,
          p_narration_per_thousand: 7.5,
        },
      },
    ]);
    state.rpcCalls = [];
    expect(await saveAiCreditSettings({ ...valid, quizCreditsPerQuestion: 0 })).toEqual({
      ok: false,
      error: "Check the numbers and try again.",
    });
  });

  it("reset usage", async () => {
    expect(await resetAiCredits("u1")).toMatchObject({ ok: true });
    expect(state.rpcCalls).toEqual([
      { name: "admin_reset_ai_credits", args: { p_user_id: "u1", p_note: "" } },
    ]);
  });

  it("refuse anyone who isn't an admin", async () => {
    state.admin = false;
    expect(await resetAiCredits("u1")).toEqual({ ok: false, error: "Admins only." });
    expect(state.rpcCalls).toEqual([]);
  });
});
