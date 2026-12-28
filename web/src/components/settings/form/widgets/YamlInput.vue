<script setup lang="ts">
/** Free-form options of an object, typed as YAML. */
import { computed, shallowRef, watch } from "vue";
import { dump, load } from "js-yaml";
import { isEqual } from "lodash-es";
import { useT } from "@/composables/useT";
import { isJsonObject } from "@/settings/formTypes";
import type { WidgetProps } from "../context";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["views/app"]);

function format(value: unknown): string {
  if (!isJsonObject(value) || Object.keys(value).length === 0) return "";
  return dump(value, { indent: 2, lineWidth: -1 }).trimEnd();
}

function parse(text: string): { value?: object; error?: string } {
  if (text.trim() === "") return { value: {} };
  let value: unknown;
  try {
    value = load(text);
  } catch {
    return { error: t("settings.yamlInvalid") };
  }
  return isJsonObject(value) ? { value } : { error: t("settings.yamlMapping") };
}

const text = shallowRef(format(props.modelValue));
const error = computed(() => parse(text.value).error);
// an undo, but not the echo of what is being typed
watch(
  () => props.modelValue,
  (value) => {
    if (!isEqual(parse(text.value).value, value ?? {})) {
      text.value = format(value);
    }
  },
);

function onInput(event: Event) {
  text.value = (event.target as HTMLTextAreaElement).value;
  const { value } = parse(text.value);
  if (value) emit("update:modelValue", value);
}
</script>

<template>
  <textarea
    :id="id"
    class="control mono"
    placeholder="key: value"
    spellcheck="false"
    :rows="Math.max(3, text.split('\n').length + 1)"
    :value="text"
    :disabled="disabled"
    :aria-label="label"
    :aria-invalid="!!error"
    @input="onInput"
  />
  <p v-if="error" class="yaml-input__error" role="alert">{{ error }}</p>
</template>

<style scoped>
.yaml-input__error {
  font-size: var(--text-sm);
  color: var(--danger);
}
</style>
