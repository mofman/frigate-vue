<script setup lang="ts">
/** FFmpeg arguments: inherited, one of the presets, or typed in. */
import { computed, shallowRef, watch } from "vue";
import { get, isEqual } from "lodash-es";
import { i18next } from "@/i18n";
import { useQuery } from "@/api/query";
import { useT } from "@/composables/useT";
import { useFormContext, type WidgetProps } from "../context";
import ChoiceInput from "./ChoiceInput.vue";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["views/settings"]);
const form = useFormContext();

type Mode = "unset" | "preset" | "manual";
type Presets = {
  hwaccel_args: string[];
  input_args: string[];
  output_args: { record: string[]; detect: string[] };
};
const { data } = useQuery<Presets>("ffmpeg/presets", {
  staleTime: Infinity,
  revalidateOnFocus: false,
});

const field = computed(() => String(props.options.ffmpegPresetField ?? ""));
const presets = computed<string[]>(
  () =>
    get(
      data.value,
      field.value === "output_args.record_sub"
        ? "output_args.record"
        : field.value,
    ) ?? [],
);

const allowInherit = computed(() => props.options.allowInherit === true);
/** a camera's own arguments fall back to the global ones */
const followsGlobal = computed(
  () =>
    form.value.level === "camera" &&
    props.path[0] !== "inputs" &&
    !allowInherit.value,
);
const isUnset = computed(() => {
  const value = props.modelValue;
  if (value === undefined || value === null) return true;
  if (allowInherit.value) return Array.isArray(value) && value.length === 0;
  if (!followsGlobal.value) return false;
  const inherited = get(form.value.config, [
    form.value.section,
    ...props.path,
  ]) as unknown;
  return inherited != null && isEqual(value, inherited);
});
const detected = computed<Mode>(() => {
  if (isUnset.value) return "unset";
  return typeof props.modelValue === "string" &&
    presets.value.includes(props.modelValue)
    ? "preset"
    : "manual";
});

// a chosen mode holds even when its value equals the inherited one, until the
// edits are saved or undone
const chosen = shallowRef<Mode>();
watch(
  () => form.value.data === form.value.baseline,
  (clean) => {
    if (clean) chosen.value = undefined;
  },
);
const mode = computed(() => chosen.value ?? detected.value);

const text = computed(() =>
  Array.isArray(props.modelValue)
    ? props.modelValue.join(" ")
    : String(props.modelValue ?? ""),
);

function choose(next: Mode) {
  const previous = mode.value;
  chosen.value = next;
  if (next === "unset") emit("update:modelValue", undefined);
  else if (next === "manual") {
    emit("update:modelValue", previous === "preset" ? "" : text.value);
  } else if (!presets.value.includes(text.value)) {
    emit("update:modelValue", presets.value[0]);
  }
}

const unsetLabel = computed(() => {
  if (followsGlobal.value) return "configForm.ffmpegArgs.useGlobalSetting";
  return (
    (props.options.unsetLabelKey as string | undefined) ??
    `configForm.ffmpegArgs.${allowInherit.value ? "inherit" : "none"}`
  );
});
const modes = computed(() => [
  { value: "unset" as const, label: t(unsetLabel.value) },
  { value: "preset" as const, label: t("configForm.ffmpegArgs.preset") },
  { value: "manual" as const, label: t("configForm.ffmpegArgs.manual") },
]);
const choices = computed(() =>
  presets.value.map((value) => {
    const key = `configForm.ffmpegArgs.presetLabels.${value}`;
    const known = i18next.exists(key, { ns: "views/settings" });
    return { value, label: known ? t(key) : value };
  }),
);
</script>

<template>
  <div class="ffmpeg-args">
    <div role="radiogroup" :aria-label="label">
      <label v-for="item in modes" :key="item.value">
        <input
          type="radio"
          :name="`${id}-mode`"
          :value="item.value"
          :checked="mode === item.value"
          :disabled="disabled || (item.value === 'preset' && !presets.length)"
          @change="choose(item.value)"
        />
        {{ item.label }}
      </label>
    </div>
    <ChoiceInput
      v-if="mode === 'preset'"
      :id="id"
      :label="label"
      :choices="choices"
      :model-value="text"
      :placeholder="t('configForm.ffmpegArgs.selectPreset')"
      :disabled="disabled"
      @update:model-value="emit('update:modelValue', $event)"
    />
    <input
      v-else-if="mode === 'manual'"
      :id="id"
      class="control mono"
      type="text"
      spellcheck="false"
      :aria-label="label"
      :value="text"
      :placeholder="t('configForm.ffmpegArgs.manualPlaceholder')"
      :disabled="disabled"
      @input="
        emit('update:modelValue', ($event.target as HTMLInputElement).value)
      "
    />
  </div>
</template>

<style scoped>
.ffmpeg-args {
  display: grid;
  gap: 10px;

  [role="radiogroup"] {
    display: grid;
    gap: 2px;
  }

  label {
    display: flex;
    align-items: center;
    gap: 8px;
    min-block-size: 28px;
    font-size: var(--text-md);
    cursor: pointer;

    &:has(:disabled) {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }

  [type="radio"] {
    accent-color: var(--accent-strong);
  }
}
</style>
