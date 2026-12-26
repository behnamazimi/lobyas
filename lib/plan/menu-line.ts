import { planName, type Plan } from "./plan";

/** Whether the account menus show the plan. Decided on the server without a
 *  lookup, so ordinary page loads stay cheap. */
export type PlanMenuMode = "shown" | "hidden";

export type PlanLoad =
  | { status: "loading" }
  | { status: "ready"; plan: Pick<Plan, "isPro"> }
  | { status: "failed" };

/** No plan yet means the row isn't a link. */
export type PlanLine = { label: string; pending: boolean };

/** The one line the menus show about the plan, or null to show nothing. */
export function planLine(mode: PlanMenuMode, load: PlanLoad): PlanLine | null {
  if (mode === "hidden" || load.status === "failed") return null;
  if (load.status === "loading") return { label: "Checking your plan…", pending: true };
  return { label: planName(load.plan), pending: false };
}
