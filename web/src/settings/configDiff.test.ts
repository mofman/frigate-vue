import { describe, expect, it } from "vitest";
import schemaFixture from "../../e2e/fixtures/mock-data/config-schema.json";
import configFixture from "../../e2e/fixtures/mock-data/config-snapshot.json";
import {
  applyOrderedMaps,
  buildConfigDataForPath,
  buildOverrides,
  changedOrderedMapPaths,
  mergeProfileOverrides,
  requiresRestartForOverrides,
  sanitizeSectionData,
} from "@/settings/configDiff";
import { REDACTED_CREDENTIAL_SENTINEL } from "@/settings/constants";
import {
  differsFromDefaults,
  parseDraftKey,
  pendingChanges,
  resetRequest,
  resolveSectionForm,
  saveRequest,
  sectionSavePayload,
} from "@/settings/sectionForm";
import { sectionConfigs } from "@/settings/sections";
import type { FrigateConfig } from "@/settings/configTypes";
import type { FormSchema } from "@/settings/formTypes";

const fullSchema = schemaFixture as unknown as FormSchema;
const config = configFixture as unknown as FrigateConfig;
const camera = Object.keys(config.cameras)[0];

const formFor = (key: string, cfg = config) => {
  const form = resolveSectionForm(parseDraftKey(key), cfg, fullSchema);
  if (!form) throw new Error(`no form for ${key}`);
  return form;
};
const payload = (key: string, data: unknown, cfg = config) =>
  sectionSavePayload(formFor(key, cfg), data);

describe("buildOverrides", () => {
  it("returns only the changed leaves", () => {
    expect(
      buildOverrides(
        { fps: 10, stationary: { interval: 5, threshold: 50 } },
        { fps: 5, stationary: { interval: 5, threshold: 40 } },
        {},
      ),
    ).toEqual({ fps: 10, stationary: { threshold: 50 } });
  });

  it("marks cleared and removed keys for deletion", () => {
    expect(buildOverrides({ a: null }, { a: 1, b: 2 }, {})).toEqual({
      a: "",
      b: "",
    });
  });

  it("ignores a value that only repeats an unsaved default", () => {
    expect(buildOverrides({ fps: 5 }, {}, { fps: 5 })).toBeUndefined();
  });

  it("sends arrays whole, including an emptied one", () => {
    expect(buildOverrides({ t: ["a", "b"] }, { t: ["a"] }, {})).toEqual({
      t: ["a", "b"],
    });
    expect(buildOverrides({ t: [] }, { t: ["a"] }, {})).toEqual({ t: [] });
  });

  it("does not report explicit nulls inside array items", () => {
    expect(
      buildOverrides([{ path: "x", args: null }], [{ path: "x" }], undefined),
    ).toBeUndefined();
  });

  it("does not send back an untouched saved credential", () => {
    const saved = { password: REDACTED_CREDENTIAL_SENTINEL, port: 1883 };
    expect(buildOverrides({ ...saved, port: 1884 }, saved, {})).toEqual({
      port: 1884,
    });
  });
});

describe("ordered maps", () => {
  const base = { streams: { main: "a", sub: "b" } };
  const moved = { streams: { sub: "b", main: "a" } };

  it("detects a pure reorder and sends the map whole", () => {
    expect(changedOrderedMapPaths(moved, base, ["streams"])).toEqual([
      "streams",
    ]);
    const result = applyOrderedMaps(undefined, moved, base, ["streams"]) as {
      streams: object;
    };
    expect(Object.keys(result.streams)).toEqual(["sub", "main"]);
  });

  it("leaves an unchanged map alone", () => {
    expect(
      applyOrderedMaps(undefined, base, base, ["streams"]),
    ).toBeUndefined();
  });
});

describe("helpers", () => {
  it("replaces arrays when merging a profile", () => {
    expect(
      mergeProfileOverrides({ track: ["person"], fps: 5 }, { track: [] }),
    ).toEqual({ track: [], fps: 5 });
  });

  it("strips hidden fields through wildcards", () => {
    expect(
      sanitizeSectionData({ filters: { car: { mask: "x", min: 1 } } }, [
        "filters.*.mask",
      ]),
    ).toEqual({ filters: { car: { min: 1 } } });
  });

  it("matches restart fields through wildcards", () => {
    expect(requiresRestartForOverrides({ fps: 1 }, ["fps"])).toBe(true);
    expect(requiresRestartForOverrides({ a: 1 }, ["fps"])).toBe(false);
    expect(requiresRestartForOverrides({ a: 1 }, [])).toBe(false);
    expect(requiresRestartForOverrides({ a: 1 }, undefined)).toBe(true);
    expect(requiresRestartForOverrides([{ path: "x" }], ["*.path"])).toBe(true);
  });

  it("nests a dotted path", () => {
    expect(buildConfigDataForPath("cameras.a.detect", { fps: 1 })).toEqual({
      cameras: { a: { detect: { fps: 1 } } },
    });
  });
});

describe("section save payload", () => {
  it("targets one camera and flags the restart", () => {
    const detect = { ...config.cameras[camera].detect, fps: 9 };
    expect(payload(`${camera}::detect`, detect)).toMatchObject({
      basePath: `cameras.${camera}.detect`,
      sanitizedOverrides: { fps: 9 },
      updateTopic: `config/cameras/${camera}/detect`,
      needsRestart: true,
    });
  });

  it("fans a global default out to every camera", () => {
    const record = { ...config.record, enabled: !config.record.enabled };
    expect(payload("record", record)).toMatchObject({
      basePath: "record",
      sanitizedOverrides: { enabled: record.enabled },
      updateTopic: "config/cameras/*/record",
      needsRestart: false,
    });
  });

  it("writes profile edits under the profile, without topic or restart", () => {
    const record = config.cameras[camera].record;
    const cfg = {
      ...config,
      cameras: {
        ...config.cameras,
        [camera]: { ...config.cameras[camera], profiles: { away: {} } },
      },
    } as unknown as FrigateConfig;
    const edited = { ...record, expire_interval: 7 };
    expect(
      payload(`${camera}::profiles.away.record`, edited, cfg),
    ).toMatchObject({
      basePath: `cameras.${camera}.profiles.away.record`,
      sanitizedOverrides: { expire_interval: 7 },
      updateTopic: undefined,
      needsRestart: false,
    });
  });

  it("has nothing to save for any untouched section", () => {
    const dirty: string[] = [];
    for (const section of Object.keys(sectionConfigs)) {
      for (const key of [section, `${camera}::${section}`]) {
        const form = resolveSectionForm(parseDraftKey(key), config, fullSchema);
        if (form && sectionSavePayload(form, form.baseline)) dirty.push(key);
      }
    }
    expect(dirty).toEqual([]);
  });

  it("builds the request bodies", () => {
    const form = formFor(`${camera}::detect`);
    const saved = payload(form.key, { ...form.baseline, fps: 9 });
    expect(saved && saveRequest(saved)).toEqual({
      requires_restart: 1,
      update_topic: `config/cameras/${camera}/detect`,
      config_data: { cameras: { [camera]: { detect: { fps: 9 } } } },
    });
    expect(resetRequest(form).config_data).toEqual({
      cameras: { [camera]: { detect: "" } },
    });
  });

  it("lists changes and knows when a global section is at its defaults", () => {
    const form = formFor("motion");
    expect(differsFromDefaults(form)).toBe(false);
    expect(
      pendingChanges(form, { ...form.baseline, threshold: 44 }),
    ).toMatchObject([{ fieldPath: "motion.threshold", value: 44 }]);
  });
});
