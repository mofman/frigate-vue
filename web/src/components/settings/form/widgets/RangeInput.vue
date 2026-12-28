<script setup lang="ts">
/** Slider between the schema's limits. */
import { computed } from "vue";
import { schemaTypes } from "@/settings/uiSchema";
import type { WidgetProps } from "../context";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();

const min = computed(() => props.schema.minimum ?? 0);
const step = computed(
  () =>
    (props.options.step as number | undefined) ??
    (schemaTypes(props.schema).includes("number") ? 0.1 : 1),
);
const value = computed(() => (props.modelValue as number | null) ?? min.value);
</script>

<template>
  <div class="range-input">
    <input
      :id="id"
      type="range"
      :min="min"
      :max="schema.maximum ?? 100"
      :step="step"
      :value="value"
      :disabled="disabled"
      :aria-label="label"
      @input="
        emit(
          'update:modelValue',
          Number(($event.target as HTMLInputElement).value),
        )
      "
    />
    <output class="mono" :for="id">{{ value }}</output>
  </div>
</template>

<style scoped>
.range-input {
  display: flex;
  align-items: center;
  gap: 12px;
  min-block-size: 36px;

  input {
    flex: 1;
    min-inline-size: 0;
    accent-color: var(--accent-strong);
  }

  output {
    min-inline-size: 5ch;
    text-align: end;
    color: var(--text-secondary);
  }
}
</style>
