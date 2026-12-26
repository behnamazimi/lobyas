import { describe, expect, it } from "vitest";
import { creditSettingsSchema, grantCreditsSchema } from "./settings-schema";

const valid = {
  freeMonthly: 40,
  proMonthly: 640,
  quizCreditsPerQuestion: 1,
  storyBaseCredits: 2,
  storyCreditsPerTerm: 0.5,
  narrationCreditsPerThousand: 7.5,
  selfTopupAmount: 30,
};

describe("creditSettingsSchema", () => {
  it("accepts the defaults", () => {
    expect(creditSettingsSchema.safeParse(valid).success).toBe(true);
  });

  it("allows a zero story base but not a free action", () => {
    expect(creditSettingsSchema.safeParse({ ...valid, quizCreditsPerQuestion: 0 }).success).toBe(
      false,
    );
    expect(creditSettingsSchema.safeParse({ ...valid, storyCreditsPerTerm: 0 }).success).toBe(
      false,
    );
    expect(
      creditSettingsSchema.safeParse({ ...valid, narrationCreditsPerThousand: 0 }).success,
    ).toBe(false);
    expect(creditSettingsSchema.safeParse({ ...valid, storyBaseCredits: 0 }).success).toBe(true);
  });

  it("rejects zero, negatives, fractional amounts, NaN and values past the database bounds", () => {
    for (const bad of [0, -1, 2.5, Number.NaN, 1_000_001]) {
      expect(creditSettingsSchema.safeParse({ ...valid, freeMonthly: bad }).success).toBe(false);
    }
    expect(creditSettingsSchema.safeParse({ ...valid, quizCreditsPerQuestion: 1001 }).success).toBe(
      false,
    );
  });
});

describe("the plan amounts", () => {
  it("must give Pro more than Free", () => {
    expect(creditSettingsSchema.safeParse({ ...valid, proMonthly: 40 }).success).toBe(false);
    expect(creditSettingsSchema.safeParse({ ...valid, proMonthly: 41 }).success).toBe(true);
  });
});

describe("grantCreditsSchema", () => {
  it("accepts a normal grant and trims the text", () => {
    const parsed = grantCreditsSchema.parse({
      userId: "u1",
      amount: 25,
      note: " why ",
    });
    expect(parsed).toEqual({ userId: "u1", amount: 25, note: "why" });
  });

  it("explains what is wrong", () => {
    const issue = (input: object) => {
      const result = grantCreditsSchema.safeParse(input);
      return result.success ? null : result.error.issues[0]?.message;
    };
    expect(issue({ userId: "u1", amount: 0 })).toBe("Enter at least 1 credit.");
    expect(issue({ userId: "u1", amount: 10_001 })).toBe("Grant at most 10,000.");
  });
});
