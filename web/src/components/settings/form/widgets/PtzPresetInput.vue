<script setup lang="ts">
/** A preset the camera reports, or any name typed in. */
import { computed } from "vue";
import { useT } from "@/composables/useT";
import ComboInput from "../../ComboInput.vue";
import type { WidgetProps } from "../context";
import { usePtzInfo } from "../usePtzInfo";

defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["views/settings"]);
const { info } = usePtzInfo(({ presets }) => !!presets?.length);
const options = computed(() =>
  (info.value?.presets ?? []).map((value) => ({ value })),
);
</script>

<template>
  <ComboInput
    :id="id"
    :label="label"
    :model-value="String(modelValue ?? '')"
    :options="options"
    :placeholder="t('configForm.ptzPresets.placeholder')"
    :empty-text="t('configForm.ptzPresets.noPresets')"
    :disabled="disabled"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>
