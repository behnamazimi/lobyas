import type { Metadata } from "next";
import { PricingPage } from "@/components/pricing/pricing-page";
import { getPlanAllowances, type PlanAllowances } from "@/lib/plan/plan-allowances";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-static";
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Plans",
  description: "Studying with Lobyas is free. See what Free includes and what Pro adds.",
};

/** Without the amounts the page still says what each plan includes. */
async function loadAllowances(): Promise<PlanAllowances> {
  try {
    return await getPlanAllowances(createAdminClient());
  } catch (err) {
    console.error("Couldn't read the plan allowances:", err);
    return { free: null, pro: null };
  }
}

export default async function PricingRoute() {
  return <PricingPage allowances={await loadAllowances()} />;
}
