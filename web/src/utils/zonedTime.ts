/** Values for datetime-local fields, read in a chosen time zone. */

/** Milliseconds the zone's clock is ahead of UTC at an instant. */
function offsetAt(ms: number, timezone?: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  }).formatToParts(ms);
  const part = (type: string) =>
    Number(parts.find((item) => item.type === type)?.value);
  const wall = Date.UTC(
    part("year"),
    part("month") - 1,
    part("day"),
    part("hour"),
    part("minute"),
    part("second"),
  );
  return wall - Math.floor(ms / 1000) * 1000;
}

/** "2026-01-31T18:05" as the zone's clock shows it. */
export function toZonedInput(ms: number, timezone?: string): string {
  return new Date(ms + offsetAt(ms, timezone)).toISOString().slice(0, 16);
}

/** The instant a field's value stands for, or NaN while it is incomplete. */
export function fromZonedInput(value: string, timezone?: string): number {
  const wall = Date.parse(`${value}Z`);
  if (Number.isNaN(wall)) return NaN;
  // measured again at the estimate, which can be across a clock change
  const estimate = wall - offsetAt(wall, timezone);
  return wall - offsetAt(estimate, timezone);
}
