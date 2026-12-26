import { describe, expect, it } from "vitest";
import { refillLines } from "./explainer";

describe("refillLines", () => {
  it("says monthly credits expire at the end of the last day, in UTC", () => {
    expect(
      refillLines({
        expiry: { at: "2026-11-01T00:00:00+00:00", amount: 12 },
        nextRefill: { at: "2026-11-01T00:00:00+00:00", amount: 20 },
      }),
    ).toEqual([
      "Some of it runs out at the end of October 31, 2026 (UTC).",
      "More arrives on November 1, 2026 (UTC).",
    ]);
  });

  it("names the day for a credit that lapses mid-day", () => {
    expect(
      refillLines({ expiry: { at: "2027-01-06T14:30:00Z", amount: 1 }, nextRefill: null }),
    ).toEqual(["Some of it runs out on January 6, 2027 (UTC)."]);
  });

  it("shows only the part that applies", () => {
    expect(
      refillLines({ expiry: null, nextRefill: { at: "2026-11-01T00:00:00Z", amount: 30 } }),
    ).toEqual(["More arrives on November 1, 2026 (UTC)."]);
    expect(refillLines({ expiry: null, nextRefill: null })).toEqual([]);
    expect(refillLines(null)).toEqual([]);
  });
});
