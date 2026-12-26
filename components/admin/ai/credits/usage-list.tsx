import Link from "next/link";
import { formatAdminDate } from "@/lib/admin/format";
import type { AiCreditUsageRow } from "@/lib/ai-credits/admin";

function PersonLink({ row }: { row: AiCreditUsageRow }) {
  return (
    <Link
      href={`/admin/people/${row.userId}`}
      prefetch={false}
      className="link font-medium text-base-content"
    >
      {row.email}
    </Link>
  );
}

export function UsageCards({ usage }: { usage: AiCreditUsageRow[] }) {
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0 md:hidden">
      {usage.map((row) => (
        <li key={row.userId} className="flex flex-col gap-3 rounded-lg border border-base-300 p-3">
          <div className="min-w-0">
            <p className="m-0 truncate">
              <PersonLink row={row} />
            </p>
            <p className="m-0 text-xs text-base-content/50">
              Last activity {formatAdminDate(row.lastActivity)}
            </p>
          </div>
          <dl className="m-0 grid grid-cols-3 gap-2 text-center">
            {[
              ["Used", row.spent],
              ["Granted", row.granted],
              ["Left", row.remaining],
            ].map(([label, value]) => (
              <div key={label} className="rounded-md bg-base-200/50 px-2 py-1.5">
                <dd className="m-0 text-base font-semibold tabular-nums text-base-content">
                  {value}
                </dd>
                <dt className="text-xs text-base-content/65">{label}</dt>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  );
}

export function UsageTable({ usage }: { usage: AiCreditUsageRow[] }) {
  return (
    <div className="hidden overflow-x-auto rounded-lg border border-base-300 md:block">
      <table className="table">
        <thead>
          <tr>
            <th>Person</th>
            <th className="text-right">Used</th>
            <th className="text-right">Granted</th>
            <th className="text-right">Left</th>
          </tr>
        </thead>
        <tbody>
          {usage.map((row) => (
            <tr key={row.userId}>
              <td>
                <p className="m-0">
                  <PersonLink row={row} />
                </p>
                <p className="m-0 text-xs text-base-content/50">
                  Last activity {formatAdminDate(row.lastActivity)}
                </p>
              </td>
              <td className="text-right tabular-nums">{row.spent}</td>
              <td className="text-right tabular-nums">{row.granted}</td>
              <td className="text-right tabular-nums">{row.remaining}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
