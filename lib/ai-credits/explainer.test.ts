import { expect, it } from "vitest";
import { formatRenewalDay } from "./explainer";

it("renews on the 1st of the next month, in UTC", () => {
  expect(formatRenewalDay(new Date("2026-12-31T23:59:59Z"))).toBe("January 1");
  expect(formatRenewalDay(new Date("2027-01-01T00:00:00Z"))).toBe("February 1");
});
