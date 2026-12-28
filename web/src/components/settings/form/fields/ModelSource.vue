<script setup lang="ts">
/** Where a model comes from: Frigate+, or a file described by hand. */
import { computed, shallowRef } from "vue";
import { useQuery } from "@/api/query";
import { useT } from "@/composables/useT";
import type { FrigatePlusModel } from "@/types/hardware";
import SegmentedToggle from "@/components/ui/SegmentedToggle.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";
import { useFormContext } from "../context";
import ChoiceInput from "../widgets/ChoiceInput.vue";

const props = defineProps<{
  path?: string | null;
  /** Frigate+ details the server adds to a saved model */
  plusId?: string;
  detector?: string;
  disabled: boolean;
}>();
const emit = defineEmits<{ change: [path: string | undefined] }>();
const { t } = useT(["views/settings"]);
const form = useFormContext();

const PREFIX = "plus://";
const plusEnabled = computed(() => !!form.value.config.plus?.enabled);
const selectedId = computed(() =>
  props.path?.startsWith(PREFIX)
    ? props.path.slice(PREFIX.length)
    : props.plusId,
);
const { data: models, isLoading } = useQuery<FrigatePlusModel[]>(
  () => (plusEnabled.value ? "plus/models" : null),
  { staleTime: 60_000, revalidateOnFocus: false },
);

// the path does not change until a Frigate+ model has been picked
const source = shallowRef<"plus" | "custom">(
  selectedId.value ? "plus" : "custom",
);
function setSource(value: "plus" | "custom") {
  source.value = value;
  if (value === "custom" && selectedId.value) emit("change", undefined);
}

const showIncompatible = shallowRef(false);
const fits = (model: FrigatePlusModel) =>
  !props.detector || model.supportedDetectors.includes(props.detector);

function describe(model: FrigatePlusModel): string {
  const date = model.trainDate && new Date(model.trainDate).toLocaleString();
  const type = t(
    `frigatePlus.modelInfo.plusModelType.${model.isBaseModel ? "baseModel" : "userModel"}`,
  );
  // every Hailo model names the same detector, the device tells them apart
  const runsOn = model.hailoDevice ?? model.supportedDetectors.join(", ");
  const size = `${model.width}x${model.height}`;
  return [date, model.baseModel, `(${type})`, model.name, `(${size})`, runsOn]
    .filter(Boolean)
    .join(" ");
}
const choices = computed(() =>
  (models.value ?? [])
    .filter(
      (model) =>
        showIncompatible.value || fits(model) || model.id === selectedId.value,
    )
    .map((model) => ({
      value: model.id,
      label: describe(model),
      disabled: !fits(model),
    })),
);
const placeholder = computed(() => {
  if (isLoading.value) {
    return t("frigatePlus.modelInfo.loadingAvailableModels");
  }
  return t(
    choices.value.length > 0
      ? "detectionModels.plusModel.noModelSelected"
      : "frigatePlus.modelInfo.noModelsAvailable",
  );
});
</script>

<template>
  <SegmentedToggle
    v-if="plusEnabled"
    class="model-source__toggle"
    :model-value="source"
    :label="t('frigatePlus.modelInfo.availableModels')"
    :options="[
      { value: 'plus', label: t('detectionModels.tabs.plus'), text: true },
      { value: 'custom', label: t('detectionModels.tabs.custom'), text: true },
    ]"
    @update:model-value="setSource"
  />
  <div v-if="plusEnabled && source === 'plus'" class="model-source__plus">
    <ChoiceInput
      :label="t('frigatePlus.modelInfo.availableModels')"
      :model-value="
        choices.some((choice) => choice.value === selectedId)
          ? (selectedId ?? '')
          : ''
      "
      :choices="choices"
      :placeholder="placeholder"
      :disabled="disabled"
      @update:model-value="emit('change', `${PREFIX}${$event}`)"
    />
    <ToggleSwitch
      v-if="models?.some((model) => !fits(model))"
      v-model="showIncompatible"
      :label="t('frigatePlus.modelInfo.showIncompatible')"
    />
  </div>
  <slot v-else />
</template>

<style scoped>
.model-source__toggle {
  justify-self: start;
}

.model-source__plus {
  display: grid;
  gap: 8px;
  max-inline-size: 42rem;
}
</style>
