/** Combines a section's schema with its presentation hints. */
import { mergeWith } from "lodash-es";
import type { FormSchema, SectionConfig, UiSchema } from "@/settings/formTypes";
import { transformSchema, type TransformedSchema } from "@/settings/schema";

function merge(target: UiSchema, source: UiSchema): UiSchema {
  return mergeWith({}, target, source, (_, next: unknown) =>
    Array.isArray(next) ? next : undefined,
  ) as UiSchema;
}

/** Apply hints at a path; "*" matches every property or any dict entry. */
function applyAtPath(
  ui: UiSchema,
  schema: FormSchema,
  path: string[],
  value: UiSchema,
): UiSchema {
  const [segment, ...rest] = path;
  if (segment === undefined) return merge(ui, value);
  const next = { ...ui };
  const descend = (key: string, child: FormSchema) => {
    next[key] = applyAtPath(
      (ui[key] as UiSchema | undefined) ?? {},
      child,
      rest,
      value,
    );
  };
  const { properties, additionalProperties } = schema;
  if (segment !== "*") {
    const child = properties?.[segment];
    if (child) descend(segment, child);
  } else if (properties) {
    for (const [key, child] of Object.entries(properties)) descend(key, child);
  } else if (typeof additionalProperties === "object") {
    descend("additionalProperties", additionalProperties);
  }
  return next;
}

export function buildFormUi(
  rawSchema: FormSchema,
  sectionConfig: SectionConfig,
  hiddenFields: string[],
): TransformedSchema {
  const { schema, uiSchema } = transformSchema(rawSchema, {
    fieldOrder: sectionConfig.fieldOrder,
    advancedFields: sectionConfig.advancedFields,
    hiddenFields,
  });

  let ui = uiSchema;
  const plain: UiSchema = {};
  for (const [key, value] of Object.entries(sectionConfig.uiSchema ?? {})) {
    if (key.includes(".") || key.includes("*")) {
      ui = applyAtPath(ui, schema, key.split("."), value as UiSchema);
    } else {
      plain[key] = value;
    }
  }
  ui = merge(ui, plain);
  if (sectionConfig.fieldGroups) ui["ui:groups"] = sectionConfig.fieldGroups;
  for (const field of hiddenFields) {
    ui = applyAtPath(ui, schema, field.split("."), { "ui:widget": "hidden" });
  }
  return { schema, uiSchema: ui };
}

/** "ui:x" keys and "ui:options" as one object, options winning. */
export function uiOptions(ui: UiSchema | undefined): Record<string, unknown> {
  const options: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(ui ?? {})) {
    if (key.startsWith("ui:") && key !== "ui:options") {
      options[key.slice(3)] = value;
    }
  }
  return {
    ...options,
    ...(ui?.["ui:options"] as Record<string, unknown> | undefined),
  };
}

/** Property names in "ui:order", with the rest where "*" stands. */
export function orderedKeys(schema: FormSchema, ui: UiSchema): string[] {
  const keys = Object.keys(schema.properties ?? {});
  const order = (ui["ui:order"] as string[] | undefined) ?? ["*"];
  const named = order.filter((key) => keys.includes(key));
  const rest = keys.filter((key) => !named.includes(key));
  return order.flatMap((key) =>
    key === "*" ? rest : named.includes(key) ? [key] : [],
  );
}

export function schemaTypes(schema: FormSchema): string[] {
  const own = schema.type === undefined ? [] : [schema.type].flat();
  const union = [...(schema.anyOf ?? []), ...(schema.oneOf ?? [])];
  return [...new Set([...own, ...union.flatMap(schemaTypes)])];
}
