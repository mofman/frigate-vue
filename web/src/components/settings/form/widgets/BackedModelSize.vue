<script setup lang="ts">
/** Size of a local model; a GenAI provider has no use for it. */
import { computed, watch } from "vue";
import { useT } from "@/composables/useT";
import { setFieldValue, useFormContext, type WidgetProps } from "../context";
import { BACKED_MODELS } from "./backedModels";
import SelectInput from "./SelectInput.vue";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["views/settings"]);
const form = useFormContext();

const kind = computed(() => BACKED_MODELS[form.value.section]);
const usesProvider = computed(() => {
  const { model } = form.value.data;
  return (
    typeof model === "string" &&
    model !== "" &&
    !kind.value.builtIn.includes(model)
  );
});

// Only a size other than the default is certain to be in the config file, and
// removing one that is not there fails. Going back to a local model needs the
// default again.
watch(usesProvider, (provider) => {
  const { default: fallback } = props.schema;
  if (provider && props.modelValue !== fallback) {
    setFieldValue(form.value, props.path, undefined);
  } else if (!provider && props.modelValue === undefined) {
    setFieldValue(form.value, props.path, fallback);
  }
});
</script>

<template>
  <select v-if="usesProvider" class="control" :aria-label="label" disabled>
    <option>{{ t(`configForm.${kind.text}Size.notApplicable`) }}</option>
  </select>
  <SelectInput
    v-else
    v-bind="props"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>
