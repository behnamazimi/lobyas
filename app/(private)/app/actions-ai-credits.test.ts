import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  signedIn: true,
  rpcData: [{ added: 30, remaining: 42 }] as { added: number; remaining: number }[] | null,
  rpcError: null as { message: string } | null,
  revalidated: [] as string[],
}));

vi.mock("next/cache", () => ({
  revalidatePath: (path: string) => void state.revalidated.push(path),
}));
vi.mock("@/lib/auth/require-session", () => ({
  requireAuthenticatedClient: async () =>
    state.signedIn
      ? {
          user: { id: "u1", email: "me@x.test" },
          supabase: {
            rpc: async () => ({ data: state.rpcData, error: state.rpcError }),
          },
        }
      : { error: "Log in to continue." },
}));
const { topUpAiCreditsAction } = await import("./actions-ai-credits");

beforeEach(() => {
  state.signedIn = true;
  state.rpcData = [{ added: 30, remaining: 42 }];
  state.rpcError = null;
  state.revalidated = [];
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("topUpAiCreditsAction", () => {
  it("adds the credits and refreshes the pages that show what is left", async () => {
    expect(await topUpAiCreditsAction()).toEqual({ ok: true });
    expect(state.revalidated).toContain("/app/settings");
  });

  it("says so when credits are switched off", async () => {
    state.rpcData = null;
    state.rpcError = { message: "topup_unavailable" };
    expect(await topUpAiCreditsAction()).toEqual({ ok: false, reason: "unavailable" });
  });

  it("refuses when the person still has plenty of credits", async () => {
    state.rpcData = null;
    state.rpcError = { message: "topup_not_needed" };
    expect(await topUpAiCreditsAction()).toEqual({ ok: false, reason: "not-needed" });
  });

  it("says so when today's free credits were already taken", async () => {
    state.rpcData = null;
    state.rpcError = { message: "topup_already_today" };
    expect(await topUpAiCreditsAction()).toEqual({ ok: false, reason: "already-today" });
  });

  it("reports other failures without leaking them", async () => {
    state.rpcData = null;
    state.rpcError = { message: "relation missing" };
    expect(await topUpAiCreditsAction()).toEqual({ ok: false, reason: "failed" });
  });

  it("refuses when signed out", async () => {
    state.signedIn = false;
    expect(await topUpAiCreditsAction()).toEqual({ ok: false, reason: "failed" });
  });
});
