import { AdminSection } from "@/components/admin/admin-section";
import { UsageCards, UsageTable } from "@/components/admin/ai/credits/usage-list";
import type { AiCreditUsageRow } from "@/lib/ai-credits/admin";

const USAGE_LIST_LIMIT = 200;

export function AdminAiCreditsUsage({ usage }: { usage: AiCreditUsageRow[] }) {
  return (
    <AdminSection
      id="ai-credits-usage"
      title="Usage"
      description="Open a person to give them extra credits or reset their month."
    >
      {usage.length === 0 ? (
        <p className="m-0 rounded-lg border border-base-300 px-4 py-6 text-center text-sm text-base-content/50">
          No one has used AI credits yet.
        </p>
      ) : (
        <>
          <UsageCards usage={usage} />
          <UsageTable usage={usage} />
        </>
      )}

      <p className="m-0 text-xs text-base-content/60">
        Used counts credits spent since credits moved to lots. Refunded requests aren&apos;t
        counted.
        {usage.length >= USAGE_LIST_LIMIT
          ? ` Showing the ${USAGE_LIST_LIMIT} most recently active people. Find anyone else under People.`
          : ""}
      </p>
    </AdminSection>
  );
}
