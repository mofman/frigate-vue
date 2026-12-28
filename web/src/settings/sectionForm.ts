/**
 * Everything the settings form needs to know about one config section, and
 * what saving it sends. The form, the change preview and the save all go
 * through resolveSectionForm(), so what is shown is what is written.
 */
import { get, isEqual, omit } from "lodash-es";
import type { CameraConfig, FrigateConfig } from "@/settings/configTypes";
import {
  applyOrderedMaps,
  buildConfigDataForPath,
  buildOverrides,
  cameraUpdateTopicMap,
  changedOrderedMapPaths,
  flattenOverrides,
  getBaseCameraSectionValue,
  getSectionConfig,
  globalCameraDefaultSections,
  mergeProfileOverrides,
  parseProfileFromSectionPath,
  requiresRestartForOverrides,
  resolveHiddenFieldEntries,
  sanitizeSectionData,
} from "@/settings/configDiff";
import {
  isJsonObject,
  type ConfigSectionData,
  type FormSchema,
  type JsonObject,
  type JsonValue,
  type SectionConfig,
} from "@/settings/formTypes";
import { applySchemaDefaults, extractSectionSchema } from "@/settings/schema";
import {
  getEffectiveDefaultsForSection,
  modifySchemaForSection,
  sanitizeOverridesForSection,
  synthesizeMissingFilters,
} from "@/settings/specialCases";

export type SectionTarget = {
  section: string;
  cameraName?: string;
  /** edit this profile's overrides instead of the camera's own config */
  profileName?: string;
};

export type SectionForm = SectionTarget & {
  key: string;
  level: "global" | "camera";
  /** dotted path of the section in the config file */
  basePath: string;
  cameraConfig?: CameraConfig;
  sectionConfig: SectionConfig;
  schema: FormSchema;
  /** resolved hidden field patterns */
  hiddenFields: string[];
  /** the stored values, without hidden fields */
  saved: ConfigSectionData;
  /** the stored values with schema defaults filled in: the untouched form */
  baseline: ConfigSectionData;
  defaults: unknown;
};

/** "section", "camera::section" or "camera::profiles.name.section" */
export function draftKey(target: SectionTarget): string {
  const path = target.profileName
    ? `profiles.${target.profileName}.${target.section}`
    : target.section;
  return target.cameraName ? `${target.cameraName}::${path}` : path;
}

export function parseDraftKey(key: string): SectionTarget {
  const split = key.indexOf("::");
  const path = split === -1 ? key : key.slice(split + 2);
  const { actualSection, profileName } = parseProfileFromSectionPath(path);
  return {
    section: actualSection,
    cameraName: split === -1 ? undefined : key.slice(0, split),
    profileName,
  };
}

function storedValue(
  config: FrigateConfig,
  { section, cameraName, profileName }: SectionTarget,
): unknown {
  if (!cameraName) return get(config, section);
  const base = getBaseCameraSectionValue(config, cameraName, section);
  if (!profileName) return base;
  const overrides = config.cameras[cameraName]?.profiles?.[profileName]?.[
    section as never
  ] as unknown;
  return isJsonObject(overrides)
    ? mergeProfileOverrides((base as object | undefined) ?? {}, overrides)
    : base;
}

export function resolveSectionForm(
  target: SectionTarget,
  config: FrigateConfig,
  fullSchema: FormSchema,
): SectionForm | undefined {
  const { section, cameraName, profileName } = target;
  const level = cameraName ? "camera" : "global";
  const cameraConfig = cameraName ? config.cameras[cameraName] : undefined;
  if (cameraName && !cameraConfig) return undefined;

  const sectionConfig = getSectionConfig(section, level);
  const rawSchema = extractSectionSchema(fullSchema, section, level);
  const context = {
    fullConfig: config,
    fullCameraConfig: cameraConfig,
    level,
    cameraName,
  } as const;
  const schema =
    rawSchema && modifySchemaForSection(section, level, rawSchema, context);
  if (!schema) return undefined;

  const raw = synthesizeMissingFilters(
    section,
    storedValue(config, target) ?? {},
    schema,
  ) as ConfigSectionData;

  let hiddenFields = resolveHiddenFieldEntries(sectionConfig.hiddenFields, {
    ...context,
    formData: raw,
  });
  if (profileName) {
    // switching profiles cannot restart Frigate, so these would do nothing
    hiddenFields = [
      ...new Set([...hiddenFields, ...(sectionConfig.restartRequired ?? [])]),
    ];
  }

  const path = profileName ? `profiles.${profileName}.${section}` : section;
  return {
    ...target,
    key: draftKey(target),
    level,
    basePath: cameraName ? `cameras.${cameraName}.${path}` : path,
    cameraConfig,
    sectionConfig,
    schema,
    hiddenFields,
    saved: sanitizeSectionData(raw, hiddenFields),
    baseline: sanitizeSectionData(
      applySchemaDefaults(schema, raw) as ConfigSectionData,
      hiddenFields,
    ),
    defaults: getEffectiveDefaultsForSection(
      section,
      level,
      schema,
      applySchemaDefaults(schema, {}),
    ),
  };
}

/** What would be written for the edited data; undefined when nothing would. */
export function sectionOverrides(
  form: SectionForm,
  data: unknown,
): JsonObject | JsonValue[] | undefined {
  const overrides = sanitizeOverridesForSection(
    form.section,
    form.level,
    applyOrderedMaps(
      buildOverrides(data, form.saved, form.defaults),
      data,
      form.saved,
      form.sectionConfig.orderedMaps ?? [],
    ),
  );
  if (!overrides || typeof overrides !== "object") return undefined;
  return Object.keys(overrides).length > 0
    ? (overrides as JsonObject | JsonValue[])
    : undefined;
}

/** Whether the data differs from the untouched form, including map order. */
export function isEdited(form: SectionForm, data: unknown): boolean {
  return (
    !isEqual(data, form.baseline) ||
    changedOrderedMapPaths(
      data,
      form.baseline,
      form.sectionConfig.orderedMaps ?? [],
    ).length > 0
  );
}

function updateTopic(form: SectionForm): string | undefined {
  const topic = cameraUpdateTopicMap[form.section];
  // profile definitions only take effect when the profile is activated
  if (form.profileName) return undefined;
  if (form.cameraName) {
    return topic ? `config/cameras/${form.cameraName}/${topic}` : undefined;
  }
  return topic && globalCameraDefaultSections.has(form.section)
    ? `config/cameras/*/${topic}`
    : `config/${form.section}`;
}

export type SectionSavePayload = {
  basePath: string;
  sanitizedOverrides: JsonObject | JsonValue[];
  updateTopic: string | undefined;
  needsRestart: boolean;
  replacePaths: string[];
};

export function sectionSavePayload(
  form: SectionForm,
  data: unknown,
): SectionSavePayload | undefined {
  const overrides = sectionOverrides(form, data);
  if (!overrides) return undefined;
  return {
    basePath: form.basePath,
    sanitizedOverrides: overrides,
    updateTopic: updateTopic(form),
    needsRestart:
      !form.profileName &&
      requiresRestartForOverrides(
        overrides,
        form.sectionConfig.restartRequired,
        true,
      ),
    replacePaths: changedOrderedMapPaths(
      data,
      form.saved,
      form.sectionConfig.orderedMaps ?? [],
    ).map((path) => `${form.basePath}.${path}`),
  };
}

/** Body of the PUT config/set request. */
export function saveRequest(payload: SectionSavePayload) {
  return {
    requires_restart: payload.needsRestart ? 1 : 0,
    update_topic: payload.updateTopic,
    config_data: buildConfigDataForPath(
      payload.basePath,
      payload.sanitizedOverrides,
    ),
    ...(payload.replacePaths.length > 0
      ? { replace_paths: payload.replacePaths }
      : {}),
  };
}

/** Body that removes the whole section, so it inherits or defaults again. */
export function resetRequest(form: SectionForm) {
  return {
    requires_restart: 1,
    update_topic: updateTopic(form),
    config_data: buildConfigDataForPath(form.basePath, ""),
  };
}

// applySchemaDefaults only descends into objects present in the data, and
// default_factory objects carry no schema default, so keep the nesting
function objectShape(value: unknown): Record<string, unknown> {
  if (!isJsonObject(value)) return {};
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, child]) => isJsonObject(child))
      .map(([key, child]) => [key, objectShape(child)]),
  );
}

/**
 * Whether a global section holds anything but defaults. One that does not may
 * be absent from the file, and deleting an absent key fails.
 */
export function differsFromDefaults(form: SectionForm): boolean {
  const current = omit(form.saved, form.sectionConfig.runtimeFields ?? []);
  const defaults = applySchemaDefaults(form.schema, objectShape(current));
  return buildOverrides(current, undefined, defaults) !== undefined;
}

export type PendingChange = SectionTarget & {
  fieldPath: string;
  value: unknown;
};

/** The edited fields one by one, for the preview. */
export function pendingChanges(
  form: SectionForm,
  data: unknown,
): PendingChange[] {
  const { section, cameraName, profileName } = form;
  return flattenOverrides(sectionOverrides(form, data) as JsonValue).map(
    ({ path, value }) => ({
      section,
      cameraName,
      profileName,
      fieldPath: path ? `${section}.${path}` : section,
      value,
    }),
  );
}
