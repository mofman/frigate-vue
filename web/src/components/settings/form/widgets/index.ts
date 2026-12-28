/** Widgets by the names the section configs use. */
import { defineAsyncComponent, type Component } from "vue";
import type { FormSchema } from "@/settings/formTypes";
import { schemaTypes } from "@/settings/uiSchema";
import ArrayTextInput from "./ArrayTextInput.vue";
import BackedModelInput from "./BackedModelInput.vue";
import BackedModelSize from "./BackedModelSize.vue";
import CameraPath from "./CameraPath.vue";
import ColorInput from "./ColorInput.vue";
import DefaultRoleInput from "./DefaultRoleInput.vue";
import FfmpegArgs from "./FfmpegArgs.vue";
import GenaiModel from "./GenaiModel.vue";
import GenaiRoles from "./GenaiRoles.vue";
import InputRoles from "./InputRoles.vue";
import OnvifProfileInput from "./OnvifProfileInput.vue";
import PasswordInput from "./PasswordInput.vue";
import PtzPresetInput from "./PtzPresetInput.vue";
import RangeInput from "./RangeInput.vue";
import SelectInput from "./SelectInput.vue";
import SwitchInput from "./SwitchInput.vue";
import SwitchList from "./SwitchList.vue";
import TagsInput from "./TagsInput.vue";
import TextareaInput from "./TextareaInput.vue";
import TextInput from "./TextInput.vue";
import TimezoneInput from "./TimezoneInput.vue";

const widgets: Record<string, Component> = {
  switch: SwitchInput,
  password: PasswordInput,
  select: SelectInput,
  range: RangeInput,
  tags: TagsInput,
  color: ColorInput,
  textarea: TextareaInput,
  // imports this file for the widget inside it
  optionalField: defineAsyncComponent(() => import("./OptionalInput.vue")),
  objectLabels: SwitchList,
  audioLabels: SwitchList,
  reviewLabels: SwitchList,
  zoneNames: SwitchList,
  birdseyeModes: SwitchList,
  ArrayAsTextWidget: ArrayTextInput,
  FfmpegArgsWidget: FfmpegArgs,
  cameraPath: CameraPath,
  inputRoles: InputRoles,
  genaiModel: GenaiModel,
  genaiRoles: GenaiRoles,
  semanticSearchModel: BackedModelInput,
  semanticSearchModelSize: BackedModelSize,
  audioTranscriptionModel: BackedModelInput,
  audioTranscriptionModelSize: BackedModelSize,
  onvifProfile: OnvifProfileInput,
  ptzPresets: PtzPresetInput,
  defaultRole: DefaultRoleInput,
  timezoneSelect: TimezoneInput,
  // the parser is only needed for the few free-form fields
  yaml: defineAsyncComponent(() => import("./YamlInput.vue")),
};

/** The named widget, or the one that suits the schema. */
export function widgetFor(schema: FormSchema, name?: string): Component {
  const named = name ? widgets[name] : undefined;
  if (named) return named;
  const types = schemaTypes(schema);
  if (schema.enum) return SelectInput;
  if (types.includes("boolean")) return SwitchInput;
  if (types.includes("array")) {
    return types.includes("string") ? ArrayTextInput : TagsInput;
  }
  return TextInput;
}

/** Widgets that show an object or array the generic fields would split up. */
export const hasWidget = (name: unknown) =>
  typeof name === "string" && name in widgets;
