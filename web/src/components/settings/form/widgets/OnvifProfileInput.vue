<script setup lang="ts">
/** Media profile the camera uses for PTZ, picked by Frigate unless set. */
import { computed } from "vue";
import { useT } from "@/composables/useT";
import LoadingSpinner from "@/components/ui/LoadingSpinner.vue";
import type { WidgetProps } from "../context";
import { usePtzInfo } from "../usePtzInfo";
import ChoiceInput from "./ChoiceInput.vue";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["views/settings"]);
const { info, waiting } = usePtzInfo(({ profiles }) => !!profiles?.length);

const choices = computed(() => {
  const profiles = (info.value?.profiles ?? []).map(({ name, token }) => ({
    value: token,
    label: name === token ? token : `${name} (${token})`,
  }));
  const saved = String(props.modelValue ?? "");
  if (saved && !profiles.some(({ value }) => value === saved)) {
    profiles.push({ value: saved, label: saved });
  }
  return [{ value: "", label: t("onvif.profileAuto") }, ...profiles];
});
</script>

<template>
  <p v-if="waiting" class="onvif-profile__waiting">
    <LoadingSpinner :size="16" /> {{ t("onvif.profileLoading") }}
  </p>
  <ChoiceInput
    v-else
    :id="id"
    :label="label"
    :disabled="disabled"
    :choices="choices"
    :model-value="String(props.modelValue ?? '')"
    @update:model-value="emit('update:modelValue', $event || null)"
  />
</template>

<style scoped>
.onvif-profile__waiting {
  display: flex;
  align-items: center;
  gap: 8px;
  min-block-size: 36px;
  font-size: var(--text-md);
  color: var(--text-secondary);
}
</style>
