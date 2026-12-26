"use client";

import { useCallback, useRef, useState } from "react";
import { getMyPlanAction } from "@/app/(private)/app/actions-ai-credits";
import type { PlanLoad, PlanMenuMode } from "@/lib/plan/menu-line";

/** Loads the plan when a menu opens, so ordinary page loads don't pay for it.
 *  Keeps the last answer on screen while it refreshes, and runs one lookup at
 *  a time. */
export function usePlan(mode: PlanMenuMode) {
  const [load, setLoad] = useState<PlanLoad>({ status: "loading" });
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (mode === "hidden" || inFlight.current) return;

    inFlight.current = true;
    try {
      const plan = await getMyPlanAction();
      setLoad(plan ? { status: "ready", plan } : { status: "failed" });
    } catch {
      setLoad({ status: "failed" });
    } finally {
      inFlight.current = false;
    }
  }, [mode]);

  return { load, refresh };
}
