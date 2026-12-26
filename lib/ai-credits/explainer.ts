import type { CreditSchedule } from "./types";

const DAY_MS = 24 * 60 * 60 * 1000;

const dateFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "long",
  day: "numeric",
  year: "numeric",
});

export function formatUtcDate(date: Date): string {
  return `${dateFormat.format(date)} (UTC)`;
}

/** Credits that lapse at a UTC midnight are gone from that moment, so the last
 *  day they can be used is the one before. */
function isUtcMidnight(date: Date): boolean {
  return date.getUTCHours() === 0 && date.getUTCMinutes() === 0 && date.getUTCSeconds() === 0;
}

/** When what's left next runs out and more arrives; empty when neither applies. */
export function refillLines(schedule: CreditSchedule | null): string[] {
  const lines: string[] = [];

  if (schedule?.expiry) {
    const at = new Date(schedule.expiry.at);
    lines.push(
      isUtcMidnight(at)
        ? `Some of it runs out at the end of ${formatUtcDate(new Date(at.getTime() - DAY_MS))}.`
        : `Some of it runs out on ${formatUtcDate(at)}.`,
    );
  }

  if (schedule?.nextRefill) {
    lines.push(`More arrives on ${formatUtcDate(new Date(schedule.nextRefill.at))}.`);
  }

  return lines;
}
