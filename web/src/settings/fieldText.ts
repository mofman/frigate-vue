/** Labels and descriptions for config fields, from the generated locale files. */
import { i18next } from "@/i18n";
import type { CameraConfig, FrigateConfig } from "@/settings/configTypes";
import { getEffectiveAttributeLabels } from "@/settings/configDiff";
import type { FormSchema } from "@/settings/formTypes";

export type FieldPath = readonly (string | number)[];

export type FieldTextContext = {
  section: string;
  level: "global" | "camera";
  config?: FrigateConfig;
  cameraConfig?: CameraConfig;
};

/** "min_initialized" to "Min Initialized" */
export function humanizeKey(value: string): string {
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

/** Display name of an object or audio label. */
export function labelName(
  label: string,
  type: "object" | "audio" = "object",
): string {
  const key = label
    .trim()
    .replace(/[-'\s_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
  const ns = type === "audio" ? "audio" : "objects";
  return i18next.exists(key, { ns })
    ? (i18next.t(key, { ns }) as string)
    : humanizeKey(label);
}

const names = (path: FieldPath) =>
  path.filter((segment): segment is string => typeof segment === "string");

/** The label right after "filters", eg person in filters.person.threshold. */
export function filterLabel(path: FieldPath): string | undefined {
  const index = path.indexOf("filters");
  const label = index === -1 ? undefined : path[index + 1];
  return typeof label === "string" ? label : undefined;
}

/**
 * The path as the locale files know it: without array indexes or the label
 * inside filters. Attributes such as faces have their own wording.
 */
export function translationPath(
  path: FieldPath,
  context: FieldTextContext,
): string {
  const segments = names(path);
  const index = segments.indexOf("filters");
  const label = segments[index + 1];
  if (index === -1 || !label || segments.length <= index + 2) {
    return segments.join(".");
  }
  const attributes = getEffectiveAttributeLabels(
    context.config,
    context.cameraConfig,
    context.level,
  );
  return [
    ...segments.slice(0, index),
    attributes.includes(label) ? "filters_attribute" : "filters",
    ...segments.slice(index + 2),
  ].join(".");
}

function translated(
  path: string,
  suffix: "label" | "description",
  { section, level }: FieldTextContext,
): string | undefined {
  const ns = level === "camera" ? "config/cameras" : "config/global";
  const keys = [`${path}.${suffix}`];
  if (!path.startsWith(`${section}.`)) {
    // dict entries carry a user chosen name that the locale files leave out
    const dot = path.indexOf(".");
    if (dot !== -1) keys.unshift(`${section}${path.slice(dot)}.${suffix}`);
    keys.unshift(`${section}.${path}.${suffix}`);
  }
  const key = keys.find((candidate) => i18next.exists(candidate, { ns }));
  return key ? (i18next.t(key, { ns }) as string) : undefined;
}

export function fieldLabel(
  path: FieldPath,
  schema: FormSchema,
  context: FieldTextContext,
): string {
  const segments = names(path);
  const filter = filterLabel(path);
  const isFilter = !!filter && segments.at(-2) === "filters";
  const text = translated(translationPath(path, context), "label", context);
  if (text && !isFilter) return text;
  if (isFilter) {
    return labelName(filter, context.section === "audio" ? "audio" : "object");
  }
  return schema.title ?? humanizeKey(segments.at(-1) ?? "");
}

export function fieldDescription(
  path: FieldPath,
  schema: FormSchema,
  context: FieldTextContext,
): string | undefined {
  return (
    translated(translationPath(path, context), "description", context) ??
    schema.description
  );
}

/**
 * Name of a changed field in the override lists. Names chosen by the user are
 * not in the locale files, so each segment is dropped in turn and put in front:
 * "filters.person.threshold" reads "Person · Threshold".
 */
export function overrideFieldLabel(section: string, fieldPath: string): string {
  const ns = "config/global";
  const label = (path: string) => {
    const key = [section, path, "label"].filter(Boolean).join(".");
    return i18next.exists(key, { ns })
      ? (i18next.t(key, { ns }) as string)
      : undefined;
  };
  const full = label(fieldPath);
  if (full) return full;
  if (!fieldPath) return humanizeKey(section);
  const segments = fieldPath.split(".");
  for (const [index, dropped] of segments.entries()) {
    const reduced = segments.filter((_, at) => at !== index).join(".");
    const text = reduced && label(reduced);
    if (text) return `${labelName(dropped)} · ${text}`;
  }
  return humanizeKey(segments.at(-1) ?? "");
}
