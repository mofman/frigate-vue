<script setup lang="ts">
/** Renders whichever field suits a schema node, with its messages. */
import { computed, type Component } from "vue";
import { useT } from "@/composables/useT";
import type { FieldPath } from "@/settings/fieldText";
import type { FormSchema, UiSchema } from "@/settings/formTypes";
import { schemaTypes } from "@/settings/uiSchema";
import ArrayField from "./ArrayField.vue";
import { useField } from "./context";
import { extras } from "./extras";
import FieldRow from "./FieldRow.vue";
import { customFields } from "./fields";
import MessageBox from "./MessageBox.vue";
import ObjectField from "./ObjectField.vue";
import { hasWidget } from "./widgets";

const props = defineProps<{
  path: FieldPath;
  schema: FormSchema;
  ui: UiSchema;
  modelValue: unknown;
  required?: boolean;
  bare?: boolean;
}>();
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();
const { t } = useT(["views/settings"]);
const { messages, errors } = useField(props);

const extra = (slot: "ui:before" | "ui:after"): Component | undefined =>
  extras[(props.ui[slot] as { render?: string } | undefined)?.render ?? ""];

const isGroup = computed(() => component.value !== FieldRow);
const component = computed<Component>(() => {
  const custom = customFields[props.ui["ui:field"] as string];
  if (custom) return custom;
  if (hasWidget(props.ui["ui:widget"])) return FieldRow;
  const types = schemaTypes(props.schema);
  if (types.includes("object")) return ObjectField;
  const { items } = props.schema;
  return types.includes("array") &&
    items &&
    !Array.isArray(items) &&
    schemaTypes(items).includes("object")
    ? ArrayField
    : FieldRow;
});
</script>

<template>
  <div class="schema-field">
    <component :is="extra('ui:before')" v-if="extra('ui:before')" />
    <template v-for="message in messages" :key="message.key">
      <MessageBox
        v-if="message.position !== 'after'"
        :severity="message.severity"
        :docs="message.docLink"
      >
        {{ t(message.messageKey, message.values) }}
      </MessageBox>
    </template>
    <component
      :is="component"
      :path="path"
      :schema="schema"
      :ui="ui"
      :model-value="modelValue"
      :required="required"
      :bare="bare"
      @update:model-value="emit('update:modelValue', $event)"
    />
    <MessageBox
      v-for="error in isGroup ? errors : []"
      :key="error"
      severity="error"
    >
      {{ error }}
    </MessageBox>
    <template v-for="message in messages" :key="message.key">
      <MessageBox
        v-if="message.position === 'after'"
        :severity="message.severity"
        :docs="message.docLink"
      >
        {{ t(message.messageKey, message.values) }}
      </MessageBox>
    </template>
    <component :is="extra('ui:after')" v-if="extra('ui:after')" />
  </div>
</template>

<style scoped>
.schema-field {
  display: grid;
  gap: 14px;
  min-inline-size: 0;
}
</style>
