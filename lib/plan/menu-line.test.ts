import { describe, expect, it } from "vitest";
import { planLine } from "./menu-line";

describe("planLine", () => {
  it("shows nothing when plans are hidden or the lookup failed", () => {
    expect(planLine("hidden", { status: "ready", plan: { isPro: true } })).toBeNull();
    expect(planLine("shown", { status: "failed" })).toBeNull();
  });

  it("is a placeholder, not a link, until the plan loads", () => {
    expect(planLine("shown", { status: "loading" })?.pending).toBe(true);
    expect(planLine("shown", { status: "ready", plan: { isPro: true } })).toEqual({
      label: "Pro",
      pending: false,
    });
  });
});
