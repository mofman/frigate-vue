<script setup lang="ts">
/** Multi line text. */
import { schemaTypes } from "@/settings/uiSchema";
import type { WidgetProps } from "../context";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();

function onInput(event: Event) {
  const { value } = event.target as HTMLTextAreaElement;
  const empty = schemaTypes(props.schema).includes("null") ? null : undefined;
  emit("update:modelValue", value === "" ? empty : value);
}
</script>

<template>
  <textarea
    :id="id"
    class="control"
    :rows="(options.rows as number | undefined) ?? 3"
    :value="(modelValue as string | null | undefined) ?? ''"
    :disabled="disabled"
    :aria-label="label"
    @input="onInput"
  />
</template>
