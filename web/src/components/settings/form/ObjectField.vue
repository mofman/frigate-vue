<script setup lang="ts">
/** The fields of an object: in a card, or plain at the root of the form. */
import { computed } from "vue";
import type { FieldPath } from "@/settings/fieldText";
import type { FormSchema, UiSchema } from "@/settings/formTypes";
import { uiOptions } from "@/settings/uiSchema";
import { useField } from "./context";
import FieldCard from "./FieldCard.vue";
import ObjectFields from "./ObjectFields.vue";

const props = defineProps<{
  path: FieldPath;
  schema: FormSchema;
  ui: UiSchema;
  modelValue: unknown;
  /** no card, the caller has already named it */
  bare?: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { label, description, docs, modified, needsRestart } = useField(props);
const options = computed(() => uiOptions(props.ui));
const plain = computed(
  () =>
    props.bare ||
    props.path.length === 0 ||
    options.value.disableNestedCard === true,
);
</script>

<template>
  <ObjectFields
    v-if="plain"
    :path="path"
    :schema="schema"
    :ui="ui"
    :model-value="modelValue"
    @update:model-value="emit('update:modelValue', $event)"
  />
  <FieldCard
    v-else
    :title="label"
    :description="description"
    :docs="docs"
    :modified="modified"
    :needs-restart="needsRestart"
    :collapsible="options.disableCollapsible !== true"
    :default-open="options.defaultOpen === true"
  >
    <ObjectFields
      :path="path"
      :schema="schema"
      :ui="ui"
      :model-value="modelValue"
      @update:model-value="emit('update:modelValue', $event)"
    />
  </FieldCard>
</template>
