import { describe, expect, it } from "vitest";
import { fromZonedInput, toZonedInput } from "./zonedTime";

describe("zoned datetime fields", () => {
  const zone = "America/New_York";

  it("shows the clock of the chosen zone", () => {
    expect(toZonedInput(Date.UTC(2026, 0, 31, 23, 5), zone)).toBe(
      "2026-01-31T18:05",
    );
  });

  it("round trips on both sides of a clock change", () => {
    for (const value of ["2026-03-08T01:30", "2026-03-08T03:30"]) {
      expect(toZonedInput(fromZonedInput(value, zone), zone)).toBe(value);
    }
  });

  it("reports an incomplete value", () => {
    expect(fromZonedInput("", zone)).toBeNaN();
  });
});
