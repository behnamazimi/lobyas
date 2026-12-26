const dateFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "long",
  day: "numeric",
  year: "numeric",
});

export function formatUtcDate(date: Date): string {
  return `${dateFormat.format(date)} (UTC)`;
}

const renewalFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "long",
  day: "numeric",
});

/** The monthly AI of every plan starts over on the 1st, in UTC. */
export function formatRenewalDay(now: Date): string {
  return renewalFormat.format(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}
