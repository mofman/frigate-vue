import { describe, expect, it } from "vitest";
import type { CameraConfig } from "./configTypes";
import {
  deleteShapeRequest,
  footprintPoints,
  formatPoints,
  insertPoint,
  listShapes,
  movePoint,
  parsePoints,
  removeLastAdded,
  saveMaskRequest,
  saveZoneRequest,
  shapeArea,
  snapToShapes,
  translatePoints,
  zoneReferenceUpdates,
} from "./shapes";

const SQUARE = "0.1,0.1,0.5,0.1,0.5,0.5,0.1,0.5";
const mask = (friendly_name: string) => ({
  friendly_name,
  enabled: true,
  coordinates: SQUARE,
});

function camera(changes: object = {}): CameraConfig {
  return {
    name: "front",
    zones: {
      drive: {
        coordinates: SQUARE,
        enabled: true,
        objects: [],
        color: [1, 2, 3],
      },
    },
    motion: { mask: { clock: mask("Clock") } },
    objects: {
      mask: { sky: mask("Sky") },
      filters: {
        person: { mask: { global_sky: mask("Sky"), bin: mask("Bin") } },
      },
    },
    ...changes,
  } as unknown as CameraConfig;
}
const shapeNamed = (config: CameraConfig, name: string, profile?: string) =>
  listShapes(config, profile).find((shape) => shape.name === name)!;

describe("points", () => {
  it("keeps coordinates through a round trip", () => {
    expect(formatPoints(parsePoints(SQUARE))).toBe(SQUARE);
  });

  it("rounds and stays inside the frame", () => {
    const points = movePoint(parsePoints(SQUARE), 0, { x: -1, y: 0.123456 });
    expect(formatPoints(points)).toBe("0,0.123,0.5,0.1,0.5,0.5,0.1,0.5");
  });

  it("takes back the point added last, wherever it is", () => {
    const points = insertPoint(parsePoints(SQUARE), { x: 0.3, y: 0.1 }, 1);
    expect(formatPoints(points)).toBe(
      "0.1,0.1,0.3,0.1,0.5,0.1,0.5,0.5,0.1,0.5",
    );
    expect(formatPoints(removeLastAdded(points))).toBe(SQUARE);
  });

  it("moves an outline without bending it at the edge", () => {
    expect(formatPoints(translatePoints(parsePoints(SQUARE), 0.9, -0.05))).toBe(
      "0.6,0.05,1,0.05,1,0.45,0.6,0.45",
    );
  });

  it("measures the covered share", () => {
    expect(shapeArea(parsePoints(SQUARE))).toBeCloseTo(0.16);
  });

  it("snaps to the nearest outline only when close", () => {
    const size = { width: 1000, height: 500 };
    const outlines = [parsePoints(SQUARE)];
    const near = snapToShapes({ x: 0.3, y: 0.11 }, outlines, size);
    expect(near.x).toBeCloseTo(0.3);
    expect(near.y).toBeCloseTo(0.1);
    const far = { x: 0.3, y: 0.2 };
    expect(snapToShapes(far, outlines, size)).toBe(far);
  });

  it("draws a square where an object stands", () => {
    expect(formatPoints(footprintPoints("0.4,0.2,0.2,0.4")!)).toBe(
      "0.47,0.57,0.53,0.57,0.53,0.63,0.47,0.63",
    );
    expect(footprintPoints("nonsense")).toBeUndefined();
  });
});

describe("listShapes", () => {
  it("leaves out the copies of global object masks", () => {
    expect(listShapes(camera()).map((shape) => shape.name)).toEqual([
      "drive",
      "clock",
      "sky",
      "bin",
    ]);
  });

  it("reads the file's values while a profile is active", () => {
    const config = camera({
      base_config: { motion: { mask: { yard: mask("Yard") } } },
    });
    expect(shapeNamed(config, "yard")).toBeDefined();
    expect(shapeNamed(config, "clock")).toBeUndefined();
  });

  it("tells overrides from base shapes", () => {
    const config = camera({
      profiles: {
        night: {
          motion: { mask: { clock: mask("Night"), extra: mask("Extra") } },
        },
      },
    });
    expect(shapeNamed(config, "drive", "night").source).toBe("base");
    expect(shapeNamed(config, "clock", "night")).toMatchObject({
      source: "override",
      friendlyName: "Night",
    });
    expect(shapeNamed(config, "extra", "night").source).toBe("profile");
  });
});

describe("requests", () => {
  const values = {
    name: "clock",
    friendlyName: "Clock",
    enabled: true,
    points: parsePoints(SQUARE),
  };

  it("renames a mask and its profile overrides in one change", () => {
    const config = camera({
      profiles: { night: { motion: { mask: { clock: mask("Night") } } } },
    });
    expect(
      saveMaskRequest(config, shapeNamed(config, "clock"), {
        ...values,
        name: "time",
      }).config_data,
    ).toEqual({
      cameras: {
        front: {
          motion: { mask: { clock: null, time: mask("Clock") } },
          profiles: {
            night: { motion: { mask: { clock: null, time: mask("Night") } } },
          },
        },
      },
    });
  });

  it("deletes the mask of one object from its filter", () => {
    const config = camera();
    expect(deleteShapeRequest(config, shapeNamed(config, "bin"))).toEqual({
      requires_restart: 0,
      update_topic: "config/cameras/front/objects",
      config_data: {
        cameras: {
          front: { objects: { filters: { person: { mask: { bin: null } } } } },
        },
      },
    });
  });

  it("writes profile changes below the profile, without a live update", () => {
    const config = camera();
    const request = saveMaskRequest(
      config,
      shapeNamed(config, "clock"),
      values,
      "night",
    );
    expect(request.update_topic).toBeUndefined();
    expect(request.config_data).toEqual({
      cameras: {
        front: {
          profiles: { night: { motion: { mask: { clock: mask("Clock") } } } },
        },
      },
    });
  });

  it("removes only zone keys that are in the file", () => {
    const zone = {
      coordinates: SQUARE,
      enabled: true,
      objects: ["person"],
      distances: ["1", "2", "3", "4"],
      color: [1, 2, 3],
    };
    const save = (config: CameraConfig) =>
      saveZoneRequest(config, shapeNamed(config, "drive"), {
        ...values,
        name: "drive",
        friendlyName: "drive",
        objects: [],
      }).config_data;
    const saved = { coordinates: SQUARE, enabled: true };
    expect(save(camera())).toEqual({
      cameras: { front: { zones: { drive: saved } } },
    });
    expect(save(camera({ zones: { drive: zone } }))).toEqual({
      cameras: {
        front: {
          zones: { drive: { ...saved, objects: null, distances: null } },
        },
      },
    });
  });

  it("moves zone references, also for a profile with a number as name", () => {
    const config = camera({
      snapshots: { required_zones: ["drive", "lawn"] },
      profiles: { 1: { zones: { drive: { inertia: 6 } } } },
    });
    expect(zoneReferenceUpdates(config, "drive", "street")).toEqual({
      snapshots: { required_zones: ["street", "lawn"] },
      profiles: { 1: { zones: { drive: null, street: { inertia: 6 } } } },
    });
    expect(zoneReferenceUpdates(config, "gate")).toEqual({});
  });
});
