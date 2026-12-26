import { describe, expect, it } from "vitest";
import { freeExtraLine, TOPUP_COPY } from "./topup-copy";

describe("top-up copy", () => {
  it("never names the admin or promises anything unlimited or instant", () => {
    for (const text of Object.values(TOPUP_COPY)) {
      expect(text).not.toMatch(/\badmin\b|unlimited|instant|automatic/i);
    }
  });
});

describe("freeExtraLine", () => {
  it("offers the extra, or says it was already taken today", () => {
    expect(freeExtraLine({ available: true })).toBe(TOPUP_COPY.eligible);
    expect(freeExtraLine({ available: false, reason: "already-today" })).toBe(
      TOPUP_COPY.alreadyToday,
    );
  });

  it("says nothing when there is still AI left or the extra is off", () => {
    expect(freeExtraLine({ available: false, reason: "balance" })).toBeNull();
    expect(freeExtraLine({ available: false, reason: "off" })).toBeNull();
    expect(freeExtraLine(undefined)).toBeNull();
  });
});
