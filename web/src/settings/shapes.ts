/**
 * Zones and masks: reading them from the config, editing their outline, and
 * the config changes that save, rename or delete them. Points are fractions
 * of the frame, as in the config file.
 */
import { get, isEmpty, setWith } from "lodash-es";
import type { CameraConfig, CameraProfileConfig } from "./configTypes";

export type ShapeType = "zone" | "motion_mask" | "object_mask";
/** where a shape comes from while a profile is being edited */
export type ShapeSource = "base" | "override" | "profile";

export type Point = {
  x: number;
  y: number;
  /** grows with every added point, so the last one can be taken back */
  id: number;
};

type StoredShape = {
  friendly_name?: string;
  enabled?: boolean;
  enabled_in_config?: boolean;
  coordinates: string;
};
type StoredZone = StoredShape &
  Partial<Omit<CameraConfig["zones"][string], keyof StoredShape>>;

export type Shape = {
  type: ShapeType;
  /** empty for one that was never saved */
  name: string;
  friendlyName?: string;
  enabled: boolean;
  enabledInConfig: boolean;
  /** labels of a zone, or the one label an object mask is limited to */
  objects: string[];
  points: Point[];
  color: string;
  source: ShapeSource;
  zone?: StoredZone;
};

export const SHAPE_TYPES: ShapeType[] = ["zone", "motion_mask", "object_mask"];
const MASK_COLORS = {
  motion_mask: "var(--shape-motion-mask)",
  object_mask: "var(--shape-object-mask)",
};
/** config sections, and update topics, by type */
const SECTIONS = {
  zone: "zones",
  motion_mask: "motion",
  object_mask: "objects",
} as const;

// --- points ----------------------------------------------------------------

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const round = (value: number) => +clamp(value).toFixed(3);

export function parsePoints(coordinates: string): Point[] {
  const numbers = coordinates.split(",").map(Number.parseFloat);
  const points: Point[] = [];
  for (let index = 0; index + 1 < numbers.length; index += 2) {
    points.push({ x: numbers[index], y: numbers[index + 1], id: index / 2 });
  }
  return points;
}

export const formatPoints = (points: Point[]) =>
  points.map(({ x, y }) => `${round(x)},${round(y)}`).join(",");

export function insertPoint(
  points: Point[],
  at: { x: number; y: number },
  index = points.length,
): Point[] {
  const id = Math.max(-1, ...points.map((point) => point.id)) + 1;
  return points.toSpliced(index, 0, { x: clamp(at.x), y: clamp(at.y), id });
}

export const movePoint = (
  points: Point[],
  index: number,
  to: { x: number; y: number },
): Point[] =>
  points.with(index, { ...points[index], x: clamp(to.x), y: clamp(to.y) });

export function removeLastAdded(points: Point[]): Point[] {
  const last = Math.max(...points.map((point) => point.id));
  return points.filter((point) => point.id !== last);
}

/** Moves the whole outline, stopping at the edges of the frame. */
export function translatePoints(
  points: Point[],
  dx: number,
  dy: number,
): Point[] {
  const limit = (values: number[], delta: number) =>
    Math.min(1 - Math.max(...values), Math.max(-Math.min(...values), delta));
  const x = limit(
    points.map((point) => point.x),
    dx,
  );
  const y = limit(
    points.map((point) => point.y),
    dy,
  );
  return points.map((point) => ({
    ...point,
    x: point.x + x,
    y: point.y + y,
  }));
}

/** Share of the frame the outline covers, 0 to 1. */
export function shapeArea(points: Point[]): number {
  const sum = points.reduce((area, { x, y }, index) => {
    const next = points[(index + 1) % points.length];
    return area + x * next.y - y * next.x;
  }, 0);
  return Math.abs(sum) / 2;
}

/**
 * The nearest place on the outline of another shape, when it is less than
 * `distance` pixels away.
 */
export function snapToShapes(
  point: { x: number; y: number },
  outlines: Point[][],
  size: { width: number; height: number },
  distance = 10,
): { x: number; y: number } {
  let best = point;
  let nearest = distance;
  for (const outline of outlines) {
    outline.forEach((start, index) => {
      const end = outline[(index + 1) % outline.length];
      const dx = (end.x - start.x) * size.width;
      const dy = (end.y - start.y) * size.height;
      const length = dx * dx + dy * dy;
      const along =
        ((point.x - start.x) * size.width * dx +
          (point.y - start.y) * size.height * dy) /
        (length || 1);
      const share = clamp(along);
      const x = start.x + share * (end.x - start.x);
      const y = start.y + share * (end.y - start.y);
      const gap = Math.hypot(
        (point.x - x) * size.width,
        (point.y - y) * size.height,
      );
      if (gap <= nearest) {
        nearest = gap;
        best = { x, y };
      }
    });
  }
  return best;
}

/** Square around where an object stands, given its `x,y,width,height`. */
export function footprintPoints(box: string): Point[] | undefined {
  const [x, y, width, height] = box.split(",").map(Number.parseFloat);
  if (![x, y, width, height].every(Number.isFinite)) return undefined;
  const centerX = x + width / 2;
  const bottom = y + height;
  const padding = 0.15 * width;
  return parsePoints(
    [
      [centerX - padding, bottom - padding],
      [centerX + padding, bottom - padding],
      [centerX + padding, bottom + padding],
      [centerX - padding, bottom + padding],
    ]
      .flat()
      .map(clamp)
      .join(","),
  );
}

// --- reading the config ----------------------------------------------------

/** The camera before the active profile was merged into it. */
const baseOf = (camera: CameraConfig): CameraConfig =>
  ({ ...camera, ...camera.base_config }) as CameraConfig;

type Masks = Record<string, StoredShape> | undefined;

/** Shapes of the config file with those of the profile over them. */
function layer<T extends StoredShape>(
  base: Record<string, T> | undefined,
  override: Record<string, T | undefined> | undefined,
): { name: string; data: T; source: ShapeSource }[] {
  const names = new Set([
    ...Object.keys(base ?? {}),
    ...Object.keys(override ?? {}),
  ]);
  return [...names].flatMap((name) => {
    const data = override?.[name] ?? base?.[name];
    if (!data) return [];
    const source: ShapeSource = !override?.[name]
      ? "base"
      : base?.[name]
        ? "override"
        : "profile";
    return [{ name, data, source }];
  });
}

export function listShapes(camera: CameraConfig, profileName?: string) {
  const base = baseOf(camera);
  const profile: CameraProfileConfig | undefined = profileName
    ? camera.profiles?.[profileName]
    : undefined;

  const toShape = (
    type: ShapeType,
    {
      name,
      data,
      source,
    }: { name: string; data: StoredShape; source: ShapeSource },
  ) => ({
    type,
    name,
    friendlyName: data.friendly_name || undefined,
    enabled: data.enabled ?? true,
    enabledInConfig: data.enabled_in_config !== false,
    points: parsePoints(data.coordinates),
    source,
  });

  const zones: Shape[] = layer<StoredZone>(
    base.zones,
    profile?.zones as Record<string, StoredZone> | undefined,
  ).map((entry) => {
    // stored as blue, green, red
    const [blue, green, red] = entry.data.color ??
      base.zones[entry.name]?.color ?? [128, 128, 0];
    return {
      ...toShape("zone", entry),
      objects: entry.data.objects ?? [],
      color: `rgb(${red} ${green} ${blue})`,
      zone: entry.data,
    };
  });

  const masks = (
    type: "motion_mask" | "object_mask",
    stored: Masks,
    override: Masks,
    objects: string[] = [],
  ): Shape[] =>
    layer(stored, override).map((entry) => ({
      ...toShape(type, entry),
      objects,
      color: MASK_COLORS[type],
    }));

  const filters = base.objects.filters as Record<string, { mask?: Masks }>;
  const profileFilters = profile?.objects?.filters as typeof filters;
  const labels = new Set([
    ...Object.keys(filters ?? {}),
    ...Object.keys(profileFilters ?? {}),
  ]);
  return [
    ...zones,
    ...masks(
      "motion_mask",
      base.motion?.mask as Masks,
      profile?.motion?.mask as Masks,
    ),
    ...masks(
      "object_mask",
      base.objects.mask as Masks,
      profile?.objects?.mask as Masks,
    ),
    ...[...labels].flatMap((label) =>
      masks(
        "object_mask",
        filters?.[label]?.mask,
        profileFilters?.[label]?.mask,
        [label],
        // the backend copies masks for all objects into every filter
      ).filter((shape) => !shape.name.startsWith("global_")),
    ),
  ];
}

/** Whether both point at the same place in the config file. */
export const isSameShape = (a: Shape, b: Shape) =>
  a.type === b.type &&
  a.name === b.name &&
  (a.type !== "object_mask" || a.objects[0] === b.objects[0]);

export const shapeTopic = (camera: string, shape: Shape) =>
  `${camera}/${shape.type}/${shape.name}`;

// --- writing the config ----------------------------------------------------

/** Camera sections whose required_zones name zones. */
const PROFILE_ZONE_LISTS = [
  "review.alerts",
  "review.detections",
  "objects.genai",
  "snapshots",
];
const ZONE_LISTS = [...PROFILE_ZONE_LISTS, "mqtt", "onvif.autotracking"];

/**
 * Changes that follow a zone's rename, or its removal without a new name:
 * every required_zones list and profile override that names it. Lists are
 * written whole, so one inherited from the global config is copied to the
 * camera. Empty when nothing else names the zone.
 */
export function zoneReferenceUpdates(
  camera: CameraConfig,
  name: string,
  newName?: string,
): Record<string, unknown> {
  const updates: Record<string, unknown> = {};
  // plain objects, or a profile called "1" would turn into a list
  const put = (path: string[], value: unknown) =>
    setWith(updates, path, value, Object);
  const moveInLists = (source: unknown, prefix: string[], lists: string[]) => {
    for (const list of lists) {
      const path = [...list.split("."), "required_zones"];
      const zones = get(source, path) as string[] | undefined;
      if (!zones?.includes(name)) continue;
      const next = zones.flatMap((zone) =>
        zone !== name ? [zone] : newName ? [newName] : [],
      );
      put([...prefix, ...path], [...new Set(next)]);
    }
  };

  moveInLists(baseOf(camera), [], ZONE_LISTS);
  for (const [profile, override] of Object.entries(camera.profiles ?? {})) {
    moveInLists(override, ["profiles", profile], PROFILE_ZONE_LISTS);
    const zone = override?.zones?.[name];
    if (zone === undefined) continue;
    put(["profiles", profile, "zones", name], null);
    if (newName) put(["profiles", profile, "zones", newName], zone);
  }
  return updates;
}

/** A mask, or its removal with null, at its place in the camera's config. */
function maskAt(
  shape: Pick<Shape, "type" | "objects">,
  masks: Record<string, unknown>,
): Record<string, unknown> {
  if (shape.type === "motion_mask") return { motion: { mask: masks } };
  const [label] = shape.objects;
  return {
    objects: label
      ? { filters: { [label]: { mask: masks } } }
      : { mask: masks },
  };
}

/** Profile overrides of a mask, following its rename or removal. */
function maskOverrideUpdates(
  camera: CameraConfig,
  shape: Shape,
  newName?: string,
): Record<string, unknown> {
  const profiles: Record<string, unknown> = {};
  for (const [profile, override] of Object.entries(camera.profiles ?? {})) {
    const path = Object.keys(maskAt(shape, {}))[0];
    const keys =
      path === "motion"
        ? ["motion", "mask"]
        : shape.objects[0]
          ? ["objects", "filters", shape.objects[0], "mask"]
          : ["objects", "mask"];
    const stored: unknown = get(override, [...keys, shape.name]);
    if (stored === undefined) continue;
    profiles[profile] = maskAt(shape, {
      [shape.name]: null,
      ...(newName ? { [newName]: stored } : {}),
    });
  }
  return isEmpty(profiles) ? {} : { profiles };
}

export type ShapeRequest = {
  requires_restart: 0 | 1;
  update_topic?: string;
  config_data: Record<string, unknown>;
};

function request(
  camera: string,
  type: ShapeType,
  changes: Record<string, unknown>,
  { profile, restart = false }: { profile?: string; restart?: boolean },
): ShapeRequest {
  return {
    requires_restart: restart ? 1 : 0,
    ...(profile
      ? {}
      : { update_topic: `config/cameras/${camera}/${SECTIONS[type]}` }),
    config_data: {
      cameras: {
        [camera]: profile ? { profiles: { [profile]: changes } } : changes,
      },
    },
  };
}

export function deleteShapeRequest(
  camera: CameraConfig,
  shape: Shape,
  profile?: string,
): ShapeRequest {
  const removed = { [shape.name]: null };
  if (shape.type !== "zone") {
    return request(
      camera.name,
      shape.type,
      {
        ...maskAt(shape, removed),
        ...(profile ? {} : maskOverrideUpdates(camera, shape)),
      },
      { profile },
    );
  }
  const references = profile ? {} : zoneReferenceUpdates(camera, shape.name);
  return request(
    camera.name,
    "zone",
    { zones: removed, ...references },
    // only object tracking picks up the lists while running
    { profile, restart: !isEmpty(references) },
  );
}

export type MaskValues = {
  name: string;
  friendlyName: string;
  enabled: boolean;
  points: Point[];
};

export function saveMaskRequest(
  camera: CameraConfig,
  shape: Shape,
  values: MaskValues,
  profile?: string,
): ShapeRequest {
  const renamed = shape.name !== "" && shape.name !== values.name;
  const masks = {
    ...(renamed ? { [shape.name]: null } : {}),
    [values.name]: {
      friendly_name: values.friendlyName,
      enabled: values.enabled,
      coordinates: formatPoints(values.points),
    },
  };
  return request(
    camera.name,
    shape.type,
    {
      ...maskAt(shape, masks),
      ...(renamed && !profile
        ? maskOverrideUpdates(camera, shape, values.name)
        : {}),
    },
    { profile },
  );
}

export type ZoneValues = MaskValues & {
  objects: string[];
  inertia?: number;
  loiteringTime?: number;
  /** real lengths of the four sides, when speed is estimated */
  distances?: number[];
  speedThreshold?: number;
};

export function saveZoneRequest(
  camera: CameraConfig,
  shape: Shape,
  values: ZoneValues,
  profile?: string,
): ShapeRequest {
  const renamed = shape.name !== "" && shape.name !== values.name;
  const baseZone = baseOf(camera).zones[shape.name];

  // Removing a key the file does not have fails. The config comes back with
  // defaults filled in, so only a value that is not empty proves it is there.
  const written = (
    renamed || !shape.name
      ? undefined
      : profile
        ? camera.profiles?.[profile]?.zones?.[shape.name]
        : baseZone
  ) as Record<string, unknown> | undefined;
  const isWritten = (key: string) => {
    const value = written?.[key];
    return value != null && !(Array.isArray(value) && value.length === 0);
  };

  const zone: Record<string, unknown> = {
    coordinates: formatPoints(values.points),
    enabled: values.enabled,
  };
  // the form does not show filters, so a renamed zone takes them along
  if (renamed && !isEmpty(baseZone?.filters)) zone.filters = baseZone.filters;
  const put = (key: string, value: unknown) => {
    if (value !== undefined) zone[key] = value;
    else if (isWritten(key)) zone[key] = null;
  };
  put("objects", values.objects.length > 0 ? values.objects : undefined);
  if (values.inertia) zone.inertia = values.inertia;
  if (values.loiteringTime !== undefined) {
    zone.loitering_time = values.loiteringTime;
  }
  put("distances", values.distances?.join(","));
  put("speed_threshold", values.distances ? values.speedThreshold : undefined);
  // the field shows the id of a zone without a name
  const { friendlyName } = values;
  const isUnnamed = !shape.friendlyName && friendlyName === shape.name;
  if (friendlyName && friendlyName !== values.name && !isUnnamed) {
    zone.friendly_name = friendlyName;
  }

  const references =
    renamed && !profile
      ? zoneReferenceUpdates(camera, shape.name, values.name)
      : {};
  return request(
    camera.name,
    "zone",
    {
      zones: {
        ...(renamed ? { [shape.name]: null } : {}),
        [values.name]: zone,
      },
      ...references,
    },
    { profile, restart: !isEmpty(references) },
  );
}
