import { describe, expect, it } from "vitest";
import { creditGate, isExhausted } from "./gate";

describe("creditGate", () => {
  it("offers the free top-up when it is available", () => {
    expect(creditGate({ available: true })).toEqual({ kind: "top-up" });
  });

  it("says to come back tomorrow after today's top-up", () => {
    expect(creditGate({ available: false, reason: "already-today" })).toEqual({
      kind: "tomorrow",
    });
  });

  it("offers nothing when the top-up is off or not needed", () => {
    expect(creditGate({ available: false, reason: "balance" })).toEqual({
      kind: "short",
    });
    expect(creditGate({ available: false, reason: "off" })).toEqual({ kind: "short" });
    expect(creditGate(undefined)).toEqual({ kind: "short" });
  });
});

describe("isExhausted", () => {
  it("is true only when credits ran out", () => {
    expect(isExhausted({ kind: "unavailable", reason: "exhausted" })).toBe(true);
    expect(isExhausted({ kind: "unavailable", reason: "none" })).toBe(false);
  });
});
