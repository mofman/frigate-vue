/** What every field in a settings form can see of the form around it. */
import { cloneDeep, get, isEqual, set, unset } from "lodash-es";
import {
  computed,
  inject,
  provide,
  type ComputedRef,
  type InjectionKey,
} from "vue";
import { i18nVersion } from "@/i18n";
import type { CameraConfig, FrigateConfig } from "@/settings/configTypes";
import { requiresRestartForFieldPath } from "@/settings/configDiff";
import {
  fieldDescription,
  fieldLabel,
  translationPath,
  type FieldPath,
} from "@/settings/fieldText";
import type { FormSchema, SectionConfig } from "@/settings/formTypes";
import { getRuntimeOverride } from "@/settings/runtimeOverrides";
import type { FieldConditionalMessage } from "@/settings/sections/types";
import { pathKey, type FieldErrors } from "@/settings/validate";

export type FormContext = {
  section: string;
  level: "global" | "camera";
  cameraName?: string;
  profileName?: string;
  config: FrigateConfig;
  cameraConfig?: CameraConfig;
  sectionConfig: SectionConfig;
  /** the values currently in the form */
  data: Record<string, unknown>;
  /** the values it started with */
  baseline: Record<string, unknown>;
  hiddenFields: string[];
  errors: FieldErrors;
  messages: FieldConditionalMessage[];
  disabled: boolean;
  /** replace the whole section's data, for fields that edit two at once */
  update: (data: Record<string, unknown>) => void;
};

const formKey: InjectionKey<ComputedRef<FormContext>> = Symbol("form");

export function provideForm(context: ComputedRef<FormContext>) {
  provide(formKey, context);
}

export function useFormContext(): ComputedRef<FormContext> {
  const context = inject(formKey);
  if (!context) throw new Error("useFormContext() outside a settings form");
  return context;
}

/**
 * Change one value from outside the field that owns it. Works on the current
 * data, so several fields can react to the same edit without losing one.
 */
export function setFieldValue(
  form: FormContext,
  path: FieldPath,
  value: unknown,
) {
  const data = cloneDeep(form.data);
  if (value === undefined) unset(data, [...path]);
  else set(data, [...path], value);
  form.update(data);
}

/** null, "" and empty containers all mean "not set". */
function compact(value: unknown): unknown {
  if (value === null || value === "") return undefined;
  if (Array.isArray(value)) return value.map(compact);
  if (typeof value !== "object") return value;
  const entries = Object.entries(value as object)
    .map(([key, child]): [string, unknown] => [key, compact(child)])
    .filter(([, child]) => child !== undefined);
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

/** Text and state of the field at a path. */
export function useField(props: { path: FieldPath; schema: FormSchema }) {
  const form = useFormContext();
  const names = computed(() =>
    props.path.filter((segment) => typeof segment === "string").join("."),
  );
  const textKey = computed(() => translationPath(props.path, form.value));
  const atRoot = computed(() => props.path.length === 0);

  return {
    form,
    label: computed(() => {
      void i18nVersion.value;
      return fieldLabel(props.path, props.schema, form.value);
    }),
    description: computed(() => {
      void i18nVersion.value;
      return fieldDescription(props.path, props.schema, form.value);
    }),
    docs: computed(() => form.value.sectionConfig.fieldDocs?.[textKey.value]),
    textKey,
    modified: computed(() => {
      const { data, baseline } = form.value;
      const at = (source: unknown) =>
        compact(atRoot.value ? source : get(source, [...props.path]));
      return !isEqual(at(data), at(baseline));
    }),
    needsRestart: computed(
      () =>
        !form.value.profileName &&
        requiresRestartForFieldPath(
          [...props.path],
          form.value.sectionConfig.restartRequired,
          true,
        ),
    ),
    runtimeOverride: computed(() =>
      form.value.level === "camera" && !form.value.profileName
        ? getRuntimeOverride(
            form.value.cameraConfig,
            form.value.section,
            names.value,
          )
        : undefined,
    ),
    messages: computed(() =>
      form.value.messages.filter((message) => message.field === names.value),
    ),
    /** errors on this field itself */
    errors: computed(() => form.value.errors[pathKey(props.path)] ?? []),
    /** errors on this field or anything inside it */
    nestedErrors: computed(() => {
      const key = pathKey(props.path);
      return Object.entries(form.value.errors)
        .filter(([at]) => at === key || at.startsWith(`${key}/`))
        .flatMap(([, list]) => list);
    }),
  };
}

export type WidgetProps = {
  id: string;
  label: string;
  schema: FormSchema;
  options: Record<string, unknown>;
  modelValue: unknown;
  disabled: boolean;
  path: FieldPath;
};
