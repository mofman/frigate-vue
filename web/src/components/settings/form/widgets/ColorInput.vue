<script setup lang="ts">
/** Colour stored as separate red, green and blue values. */
import { computed } from "vue";
import type { WidgetProps } from "../context";

type Rgb = { red: number; green: number; blue: number };

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();

const color = computed<Rgb>(() => ({
  red: 255,
  green: 255,
  blue: 255,
  ...(props.modelValue as Partial<Rgb> | null | undefined),
}));
const hex = computed(
  () =>
    `#${[color.value.red, color.value.green, color.value.blue]
      .map((part) => part.toString(16).padStart(2, "0"))
      .join("")}`,
);

function onInput(event: Event) {
  const value = parseInt((event.target as HTMLInputElement).value.slice(1), 16);
  emit("update:modelValue", {
    red: (value >> 16) & 255,
    green: (value >> 8) & 255,
    blue: value & 255,
  });
}
</script>

<template>
  <div class="color-input">
    <input
      :id="id"
      type="color"
      :value="hex"
      :disabled="disabled"
      :aria-label="label"
      @input="onInput"
    />
    <span class="mono"
      >{{ color.red }}, {{ color.green }}, {{ color.blue }}</span
    >
  </div>
</template>

<style scoped>
.color-input {
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--text-secondary);

  input {
    inline-size: 52px;
    block-size: 36px;
    padding: 3px;
    border: 1px solid var(--glass-border);
    border-radius: var(--radius-xs);
    background: var(--bg-deep);
    cursor: pointer;
  }
}
</style>
