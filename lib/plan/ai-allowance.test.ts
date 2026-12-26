import { describe, expect, it } from "vitest";
import { testCosts as costs } from "@/lib/ai-credits/test-costs";
import { describeAllowance, moreQuestionsHint, moreStoriesHint } from "./ai-allowance";

describe("describeAllowance", () => {
  it("turns credits into stories or questions", () => {
    expect(describeAllowance(20, costs)).toBe("about 4 short stories or 20 quiz questions");
    expect(describeAllowance(9, costs)).toBe("about 1 short story or 9 quiz questions");
  });

  it("leaves out what no longer fits", () => {
    expect(describeAllowance(4, costs)).toBe("about 4 quiz questions");
    expect(describeAllowance(1, costs)).toBe("about 1 quiz question");
    expect(describeAllowance(0, costs)).toBeNull();
  });

  it("rounds big numbers down", () => {
    expect(describeAllowance(627, costs)).toBe("about 120 short stories or 620 quiz questions");
  });

  it("follows the admin's prices", () => {
    const pricier = { ...costs, quiz: { baseCredits: 2, creditsPerUnit: 0.1, unitSize: 1 } };
    expect(describeAllowance(3, pricier)).toBe("about 10 quiz questions");
  });
});

describe("the running-low hints", () => {
  it("count what is left, and never say zero", () => {
    expect(moreStoriesHint(9, costs)).toBe("Enough for about 1 more short story.");
    expect(moreStoriesHint(4, costs)).toBeNull();
    expect(moreQuestionsHint(9, costs)).toBe("Enough for about 9 more quiz questions.");
  });
});
