import { describe, expect, it } from "vitest";
import { isPlannableDate } from "./date-plan";

describe("isPlannableDate", () => {
  it.each([
    ["tomorrow", "2026-12-27", true],
    ["a year ahead", "2027-12-26", true],
    ["today", "2026-12-26", false],
    ["over a year ahead", "2027-12-27", false],
    ["a day that doesn't exist", "2027-02-30", false],
    ["not a day", "soon", false],
  ])("%s", (_label, date, expected) => {
    expect(isPlannableDate(date, "2026-12-26")).toBe(expected);
  });
});
