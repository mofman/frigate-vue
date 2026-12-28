import { describe, expect, it } from "vitest";
import schemaFixture from "../../e2e/fixtures/mock-data/config-schema.json";
import configFixture from "../../e2e/fixtures/mock-data/config-snapshot.json";
import {
  buildClonedCameraPayloads,
  buildClonePreviewItems,
  resolutionsMatch,
  type CloneCategoryKey,
} from "./cameraClone";
import type { FrigateConfig } from "./configTypes";
import type { FormSchema } from "./formTypes";

const ZONE = {
  coordinates: "0.1,0.1,0.5,0.1,0.5,0.5",
  enabled: true,
  inertia: 3,
  loitering_time: 0,
  objects: [],
  filters: {},
};
function clone(target: string, isNew: boolean, keys: CloneCategoryKey[]) {
  const config = structuredClone(configFixture) as unknown as FrigateConfig;
  const source = config.cameras.front_door;
  source.motion.threshold = 44;
  source.zones = { drive: ZONE } as never;
  source.ffmpeg.inputs = [
    { path: "rtsp://*:*@10.0.0.5/main", roles: ["detect"] },
  ] as never;
  return buildClonedCameraPayloads({
    sourceCfg: source,
    sourceName: "front_door",
    targetInput: target,
    targetIsNew: isNew,
    selectedKeys: new Set(keys),
    fullConfig: config,
    fullSchema: schemaFixture as unknown as FormSchema,
    rawPaths: {
      cameras: {
        front_door: {
          ffmpeg: {
            inputs: [{ path: "rtsp://me:pw@10.0.0.5/main", roles: ["detect"] }],
          },
        },
      },
    } as never,
  });
}

describe("cloning a camera", () => {
  it("sends only what differs, and only what was chosen", () => {
    const [motion, ...rest] = clone("garage", false, ["motion"]);
    expect(rest).toEqual([]);
    expect(motion.basePath).toBe("cameras.garage.motion");
    expect(motion.sanitizedOverrides).toEqual({ threshold: 44 });
    expect(JSON.stringify(clone("garage", false, ["zones"]))).toContain(
      "drive",
    );
  });

  it("makes a new camera in one change, with the real address", () => {
    const payloads = clone("Side Gate", true, ["ffmpeg_live", "motion"]);
    expect(payloads).toHaveLength(1);
    expect(payloads[0].basePath).toBe("cameras.side_gate");
    expect(payloads[0].updateTopic).toBe("config/cameras/side_gate/add");
    const text = JSON.stringify(payloads[0].sanitizedOverrides);
    expect(text).toContain("rtsp://me:pw@10.0.0.5/main");
    // the preview is for looking at, so it keeps the password hidden
    const preview = JSON.stringify(
      buildClonePreviewItems(payloads, "side_gate"),
    );
    expect(preview).not.toContain("me:pw");
  });

  it("tells when masks would not fit", () => {
    const detect = (width: number, height: number) =>
      ({ width, height }) as never;
    expect(resolutionsMatch(detect(1280, 720), detect(1280, 720))).toBe(true);
    expect(resolutionsMatch(detect(1280, 720), detect(640, 480))).toBe(false);
  });
});
