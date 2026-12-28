/** Types for the schema driven settings forms. */
import type { CameraConfig, FrigateConfig } from "@/settings/configTypes";
import type {
  ConditionalMessage,
  FieldConditionalMessage,
} from "@/settings/sections/types";

/** A JSON schema node as Pydantic generates it, after refs are resolved. */
export type FormSchema = {
  type?: string | string[];
  title?: string;
  description?: string;
  default?: unknown;
  enum?: unknown[];
  examples?: unknown[];
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  multipleOf?: number;
  minLength?: number;
  maxLength?: number;
  required?: string[];
  properties?: Record<string, FormSchema>;
  additionalProperties?: boolean | FormSchema;
  items?: FormSchema | FormSchema[];
  anyOf?: FormSchema[];
  oneOf?: FormSchema[];
  [key: string]: unknown;
};

/** Per-field presentation hints, nested the same way as the schema. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type UiSchema = Record<string, any>;

/** Error collector handed to a section validation, nested like the data. */
export type FormValidation = {
  addError: (message: string) => void;
  __errors?: string[];
  [key: string]: unknown;
};

export type JsonPrimitive = string | number | boolean | null;

export type JsonValue = JsonPrimitive | JsonObject | JsonArray;

export interface JsonObject {
  [key: string]: JsonValue;
}

export type JsonArray = JsonValue[];

export type ConfigSectionData = JsonObject;

export type HiddenFieldContext = {
  fullConfig: FrigateConfig;
  fullCameraConfig?: CameraConfig;
  level: "global" | "camera" | "replay";
  cameraName?: string;
  // Saved form data for the current section/scope (i.e. rawFormData in
  // BaseSection.tsx). Not the user's in-flight the form edits. Optional because
  // most hidden-field callsites compute patterns without a specific section
  // value on hand; resolvers fall back to fullCameraConfig / fullConfig.
  formData?: ConfigSectionData;
};

export type HiddenFieldEntry = string | ((ctx: HiddenFieldContext) => string[]);

export type ConfigFormContext = {
  level?: "global" | "camera";
  cameraName?: string;
  /** Config section being edited, e.g. "audio" or "review". */
  sectionPath?: string;
  globalValue?: JsonValue;
  cameraValue?: JsonValue;
  overrides?: JsonValue;
  hasChanges?: boolean;
  extraHasChanges?: boolean;
  setExtraHasChanges?: (hasChanges: boolean) => void;
  formData?: JsonObject;
  /** Key order of each ordered map, so reorders re-render fields */
  orderedMapsKeyOrder?: string[][];
  pendingDataBySection?: Record<string, ConfigSectionData>;
  onPendingDataChange?: (
    sectionKey: string,
    cameraName: string | undefined,
    data: ConfigSectionData | null,
  ) => void;
  baselineFormData?: JsonObject;
  hiddenFields?: string[];
  onFormDataChange?: (data: ConfigSectionData) => void;
  fullCameraConfig?: CameraConfig;
  fullConfig?: FrigateConfig;
  i18nNamespace?: string;
  sectionI18nPrefix?: string;
  sectionDocs?: string;
  fieldDocs?: Record<string, string>;
  restartRequired?: string[];
  requiresRestart?: boolean;
  t?: (key: string, options?: Record<string, unknown>) => string;
  isProfile?: boolean;
};

export interface SectionConfig {
  /** Field ordering within the section */
  fieldOrder?: string[];
  /** Fields to group together */
  fieldGroups?: Record<string, string[]>;
  /** Fields to hide from UI */
  hiddenFields?: HiddenFieldEntry[];
  /** Fields to show in advanced section */
  advancedFields?: string[];
  /** Fields to compare for override detection */
  overrideFields?: string[];
  /** Documentation link for the section */
  sectionDocs?: string;
  /** Per-field documentation links */
  fieldDocs?: Record<string, string>;
  /** Fields that require restart when modified (empty means none; undefined uses default) */
  restartRequired?: string[];
  /** Whether to enable live validation */
  liveValidate?: boolean;
  /** Additional uiSchema overrides */
  uiSchema?: UiSchema;
  /** Optional custom validation for section data */
  customValidate?: (
    formData: unknown,
    errors: FormValidation,
  ) => FormValidation;
  /** Conditional messages displayed as banners above the section form */
  messages?: ConditionalMessage[];
  /** Conditional messages displayed inline with specific fields */
  fieldMessages?: FieldConditionalMessage[];
  /** Maps whose key order is saved (e.g. live stream ladder order) */
  orderedMaps?: string[];
  /** Fields the backend resolves at runtime, ignored when checking for reset */
  runtimeFields?: string[];
  /** Hide the Reset to Global / Reset to Default button */
  hideReset?: boolean;
}

export function isJsonObject(value: unknown): value is JsonObject {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
