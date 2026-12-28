<script setup lang="ts">
/** A list of strings edited as text: one per line, or separated by spaces. */
import { computed, shallowRef, watch } from "vue";
import { isEqual } from "lodash-es";
import type { WidgetProps } from "../context";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const multiline = computed(() => props.options.multiline === true);

function toText(value: unknown): string {
  if (Array.isArray(value)) return value.join(multiline.value ? "\n" : " ");
  return typeof value === "string" ? value : "";
}

function toList(text: string): string[] {
  const parts = multiline.value ? text.split("\n") : text.split(/\s+/);
  return parts.filter((part) => part.trim() !== "");
}

// the raw text stays while typing, or a new line would vanish at once
const text = shallowRef(toText(props.modelValue));
watch(
  () => props.modelValue,
  (value) => {
    if (!isEqual(toList(text.value), toList(toText(value)))) {
      text.value = toText(value);
    }
  },
);

function onInput(event: Event) {
  text.value = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  emit("update:modelValue", toList(text.value));
}
</script>

<template>
  <textarea
    v-if="multiline"
    :id="id"
    class="control"
    :rows="(options.rows as number | undefined) ?? 3"
    :value="text"
    :disabled="disabled"
    :aria-label="label"
    @input="onInput"
  />
  <input
    v-else
    :id="id"
    class="control"
    type="text"
    :value="text"
    :disabled="disabled"
    :aria-label="label"
    @input="onInput"
  />
</template>
