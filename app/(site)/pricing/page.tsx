import type { Metadata } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { PricingPage } from "@/components/pricing/pricing-page";
import { getPlanAllowances, type PlanAllowances } from "@/lib/plan/plan-allowances";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-static";
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Plans",
  description: "Studying with Lobyas is free. See what Free includes and what Pro adds.",
};

/** A build without a database still gets the page, without the amounts. Later a
 *  failure is thrown, so the last good page stays up. */
async function loadAllowances(): Promise<PlanAllowances> {
  try {
    return await getPlanAllowances(createAdminClient());
  } catch (err) {
    if (process.env.NEXT_PHASE !== PHASE_PRODUCTION_BUILD) throw err;
    console.error("Couldn't read the plan allowances:", err);
    return { free: null, pro: null };
  }
}

export default async function PricingRoute() {
  return <PricingPage allowances={await loadAllowances()} />;
}
