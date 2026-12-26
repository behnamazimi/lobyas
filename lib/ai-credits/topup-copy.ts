import type { TopUpState } from "./types";

export const TOPUP_COPY = {
  button: "Get more for free",
  working: "Adding…",
  failed: "Couldn't add more. Try again.",
  unavailable: "Free extra AI isn't available right now.",
  notNeeded: "You still have AI left.",
  alreadyToday: "You've had today's free extra. You can get more tomorrow.",
  eligible: "You can get some extra for free today.",
  added: "Added. You can keep going.",
} as const;

/** The line about the free extra, or null to show nothing. */
export function freeExtraLine(topUp: TopUpState | undefined): string | null {
  if (topUp?.available) return TOPUP_COPY.eligible;
  if (topUp?.reason === "already-today") return TOPUP_COPY.alreadyToday;
  return null;
}
