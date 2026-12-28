/** What the switch list widget offers for each kind of list. */
import type { CameraConfig, FrigateConfig } from "@/settings/configTypes";
import { labelName } from "@/settings/fieldText";

export type SwitchListKind =
  | "objectLabels"
  | "audioLabels"
  | "reviewLabels"
  | "zoneNames"
  | "birdseyeModes";

type Source = {
  config: FrigateConfig;
  cameraConfig?: CameraConfig;
  data: Record<string, unknown>;
};
type Translate = (key: string) => string;

type SwitchList = {
  values: (source: Source, audioLabels: string[]) => string[];
  label: (value: string, source: Source, t: Translate) => string;
  search?: boolean;
  /** values that are not in the list can be typed in */
  allowCustom?: boolean;
  /** the list has its own order rather than an alphabetic one */
  keepOrder?: boolean;
};

const strings = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];

const audioOf = ({ config, cameraConfig }: Source) =>
  cameraConfig?.audio ?? config.audio;

export const switchLists: Record<SwitchListKind, SwitchList> = {
  objectLabels: {
    // the current selection stays listed even when no model knows the label
    values: ({ config, cameraConfig, data }) => [
      ...(config.models ?? []).flatMap((model) =>
        strings(Object.values(model.labelmap ?? {})).filter((name) =>
          name.trim(),
        ),
      ),
      ...strings((cameraConfig?.objects ?? config.objects)?.track),
      ...strings(data.track),
    ],
    label: (value) => labelName(value),
    search: true,
  },
  audioLabels: {
    values: (source, audioLabels) => [
      ...audioLabels.map((name) => name.trim()).filter(Boolean),
      ...strings(audioOf(source)?.listen),
      ...strings(source.data.listen),
    ],
    label: (value) => labelName(value, "audio"),
    search: true,
  },
  reviewLabels: {
    values: (source) => {
      const { config, cameraConfig, data } = source;
      const audio = audioOf(source);
      return [
        ...strings((cameraConfig?.objects ?? config.objects)?.track),
        ...(audio?.enabled_in_config ? strings(audio.listen) : []),
        ...[data.alerts, data.detections].flatMap((part) =>
          strings((part as { labels?: unknown } | undefined)?.labels),
        ),
      ];
    },
    label: (value, source) =>
      labelName(
        value,
        strings(audioOf(source)?.listen).includes(value) ? "audio" : "object",
      ),
    allowCustom: true,
  },
  zoneNames: {
    values: ({ cameraConfig }) => Object.keys(cameraConfig?.zones ?? {}),
    label: (value, { cameraConfig }) =>
      cameraConfig?.zones[value]?.friendly_name || value,
  },
  birdseyeModes: {
    values: () => [
      "continuous",
      "motion",
      "all_objects",
      "alerts",
      "detections",
    ],
    label: (value, _, t) => t(`configForm.birdseyeModes.options.${value}`),
    keepOrder: true,
  },
};
