<script setup lang="ts">
/** The browser's time zone, or a fixed one. */
import { computed } from "vue";
import { useT } from "@/composables/useT";
import type { WidgetProps } from "../context";
import ChoiceInput from "./ChoiceInput.vue";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["views/settings"]);

const choices = computed(() => [
  { value: "", label: t("configForm.timezone.defaultOption") },
  ...Intl.supportedValuesOf("timeZone").map((zone) => ({
    value: zone,
    label: zone,
  })),
]);
</script>

<template>
  <ChoiceInput
    :id="id"
    :label="label"
    :disabled="disabled"
    :choices="choices"
    :model-value="String(props.modelValue ?? '')"
    @update:model-value="emit('update:modelValue', $event || null)"
  />
</template>
