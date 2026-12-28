<script setup lang="ts">
/** Role given to users the proxy names no role for. */
import { computed } from "vue";
import { useT } from "@/composables/useT";
import { useFormContext, type WidgetProps } from "../context";
import ChoiceInput from "./ChoiceInput.vue";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["views/settings"]);
const form = useFormContext();

const BUILT_IN = ["admin", "viewer"];
const choices = computed(() => [
  ...BUILT_IN.map((role) => ({
    value: role,
    label: t(`configForm.defaultRole.${role}`),
  })),
  ...Object.keys(form.value.config.auth?.roles ?? {})
    .filter((role) => !BUILT_IN.includes(role))
    .map((role) => ({ value: role, label: role })),
  { value: "none", label: t("configForm.defaultRole.none") },
]);
</script>

<template>
  <ChoiceInput
    :id="id"
    :label="label"
    :disabled="disabled"
    :choices="choices"
    :model-value="String(props.modelValue || 'viewer')"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>
