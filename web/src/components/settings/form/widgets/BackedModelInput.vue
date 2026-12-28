<script setup lang="ts">
/** A model that runs in Frigate, or a GenAI provider that has the role. */
import { computed } from "vue";
import { useT } from "@/composables/useT";
import { useFormContext, type WidgetProps } from "../context";
import { BACKED_MODELS } from "./backedModels";

const props = defineProps<WidgetProps>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["views/settings"]);
const form = useFormContext();

const kind = computed(() => BACKED_MODELS[form.value.section]);
const value = computed(() => String(props.modelValue ?? ""));
const groups = computed(() => {
  const providers = Object.entries(form.value.config.genai ?? {})
    .filter(([, provider]) =>
      (provider?.roles as string[] | undefined)?.includes(kind.value.role),
    )
    .map(([name]) => name);
  return [
    { label: "builtIn", names: kind.value.builtIn },
    { label: "genaiProviders", names: providers },
  ].filter((group) => group.names.length > 0);
});
const isKnown = computed(() =>
  groups.value.some((group) => group.names.includes(value.value)),
);
</script>

<template>
  <select
    :id="id"
    class="control"
    :aria-label="label"
    :disabled="disabled"
    :value="value"
    @change="
      emit('update:modelValue', ($event.target as HTMLSelectElement).value)
    "
  >
    <option v-if="!isKnown" :value="value">
      {{ value || t(`configForm.${kind.text}.placeholder`) }}
    </option>
    <optgroup
      v-for="group in groups"
      :key="group.label"
      :label="t(`configForm.${kind.text}.${group.label}`)"
    >
      <option v-for="name in group.names" :key="name" :value="name">
        {{ name }}
      </option>
    </optgroup>
  </select>
</template>
