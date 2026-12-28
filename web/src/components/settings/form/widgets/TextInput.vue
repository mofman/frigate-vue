<script setup lang="ts">
/** Text or number. Keeps what was typed, so "1." survives on the way to 1.5. */
import { computed, shallowRef, watch } from "vue";
import { schemaTypes } from "@/settings/uiSchema";
import type { WidgetProps } from "../context";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();

const types = computed(() => schemaTypes(props.schema));
const isNumeric = computed(
  () => types.value.includes("number") || types.value.includes("integer"),
);
const isNullable = computed(() => types.value.includes("null"));
// the numeric keypads on iOS have no minus key
const inputMode = computed(() => {
  if (!isNumeric.value || types.value.includes("string")) return undefined;
  const minimum = props.schema.minimum ?? props.schema.exclusiveMinimum ?? 0;
  if (props.options.signed === true || minimum < 0) return undefined;
  return types.value.includes("number") ? "decimal" : "numeric";
});

const toText = (value: unknown) =>
  value === null || value === undefined ? "" : String(value);

function parse(raw: string): unknown {
  if (raw === "") return isNullable.value ? null : undefined;
  // an unfinished number stays text, which validation then points out
  return isNumeric.value && /^-?(\d+\.?\d*|\.\d+)$/.test(raw.trim())
    ? Number(raw)
    : raw;
}

const text = shallowRef(toText(props.modelValue));
watch(
  () => props.modelValue,
  (value) => {
    if (toText(parse(text.value)) !== toText(value)) text.value = toText(value);
  },
);

function onInput(event: Event) {
  text.value = (event.target as HTMLInputElement).value;
  emit("update:modelValue", parse(text.value));
}
</script>

<template>
  <input
    :id="id"
    class="control"
    type="text"
    :inputmode="inputMode"
    :value="text"
    :disabled="disabled"
    :placeholder="(options.placeholder as string | undefined) ?? ''"
    :aria-label="label"
    @input="onInput"
  />
</template>
