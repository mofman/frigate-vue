import { describe, expect, it } from "vitest";
import configFixture from "../../e2e/fixtures/mock-data/config-snapshot.json";
import { configChecks } from "./configChecks";
import type { FrigateConfig } from "./configTypes";

type Loose = Record<string, never> & {
  cameras: Record<string, { record: { enabled: boolean } }>;
};
function idsFor(change: (config: Loose) => void) {
  const config = structuredClone(configFixture) as unknown as Loose;
  change(config);
  return configChecks(config as unknown as FrigateConfig, (key) => key);
}

describe("configChecks", () => {
  it("lists a camera's own problem with a link to the page that fixes it", () => {
    const checks = idsFor((config) => {
      for (const camera of Object.values(config.cameras)) {
        (camera as unknown as { detect: object }).detect = {
          ...(camera as unknown as { detect: object }).detect,
          fps: 20,
        };
      }
    });
    const [check] = checks.filter((item) => item.camera === "garage");
    expect(check.id).toMatch(/^config:detect:.+:camera\.garage$/);
    expect(check.link).toBe("/settings?page=cameraDetect&camera=garage");
    expect(new Set(checks.map((item) => item.id)).size).toBe(checks.length);
  });

  it("states a problem inherited from the global config once", () => {
    const high = idsFor((config) => {
      const size = { width: 3840, height: 2160 };
      Object.assign(config.detect, size);
      for (const camera of Object.values(config.cameras)) {
        (camera as unknown as { detect: object }).detect = {
          ...(config.detect as object),
        };
      }
    }).filter((item) => item.id.includes("detect-resolution-high"));
    expect(high.map((item) => item.id)).toEqual([
      "config:detect:detect-resolution-high:global",
    ]);
  });

  it("ignores cameras that are off", () => {
    const checks = idsFor((config) => {
      for (const camera of Object.values(config.cameras)) {
        (camera as unknown as { enabled: boolean }).enabled = false;
      }
    });
    expect(checks.filter((item) => item.camera)).toEqual([]);
  });
});
