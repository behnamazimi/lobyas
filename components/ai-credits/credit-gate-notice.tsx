import type { ReactNode } from "react";
import { Banner } from "@/components/kit";
import type { CreditGate } from "@/lib/ai-credits/gate";
import { TOPUP_COPY } from "@/lib/ai-credits/topup-copy";

/** The calm notice shown when a request can't be paid for. It says what is
 *  missing, offers the free extra when the person is eligible, and leaves the
 *  other ways forward (a smaller request, a free alternative) as `children`.
 *  The top-up button itself lives where the person is already looking: the
 *  setup footer's main button, or `action` in a spot with no main button. */
export function CreditGateNotice({
  gate,
  summary,
  action,
  children,
}: {
  gate: CreditGate;
  /** What is missing, e.g. "Not enough AI left for this story." */
  summary: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}) {
  const hasActions = Boolean(action) || Boolean(children);
  return (
    <Banner
      action={
        hasActions ? (
          <>
            {action}
            {children}
          </>
        ) : undefined
      }
    >
      {summary}{" "}
      {gate.kind === "top-up" ? (
        <span className="font-extrabold">{TOPUP_COPY.eligible}</span>
      ) : gate.kind === "tomorrow" ? (
        TOPUP_COPY.alreadyToday
      ) : null}
    </Banner>
  );
}
