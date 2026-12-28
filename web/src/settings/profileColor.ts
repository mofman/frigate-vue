/** A steady colour per profile, by its place among all profile names. */
const COLORS = 8;

export function profileColor(name: string, names: string[]): string {
  const index = Math.max(0, [...names].sort().indexOf(name));
  return `var(--chart-${(index % COLORS) + 1})`;
}
