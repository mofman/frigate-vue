<script setup lang="ts">
/** The whole form of a config section, drawn from its JSON schema. */
import { computed } from "vue";
import type { UiSchema, FormSchema } from "@/settings/formTypes";
import { provideForm, type FormContext } from "./context";
import SchemaField from "./SchemaField.vue";

const props = defineProps<{
  schema: FormSchema;
  ui: UiSchema;
  context: FormContext;
}>();
provideForm(computed(() => props.context));
</script>

<template>
  <div class="schema-form">
    <SchemaField
      :path="[]"
      :schema="schema"
      :ui="ui"
      :model-value="context.data"
      @update:model-value="context.update($event as Record<string, unknown>)"
    />
  </div>
</template>

<style scoped>
.schema-form {
  container: form / inline-size;
}
</style>
